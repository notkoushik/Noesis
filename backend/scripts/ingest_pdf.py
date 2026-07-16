import os
import sys
import json
import subprocess
from pypdf import PdfReader
from dotenv import load_dotenv

# Add current directory to path so we can import ingest.py
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

# Load environment variables
load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"))

try:
    from ingest import run_state_graph
except ImportError as e:
    print(f"Error importing ingest.py: {e}", file=sys.stderr)
    sys.exit(1)

def lookup_book_by_slug(slug: str):
    """Query Prisma database via a small node subprocess to find the book and owner IDs."""
    script_dir = os.path.dirname(os.path.abspath(__file__))
    backend_dir = os.path.dirname(script_dir)
    
    node_code = f"""
    import {{ prisma }} from './infrastructure/prisma/client.js';
    async function main() {{
        try {{
            const book = await prisma.book.findFirst({{
                where: {{ slug: '{slug}' }}
            }});
            if (book) {{
                console.log(JSON.stringify({{
                    success: true,
                    book_id: book.id,
                    owner_id: book.ownerId,
                    title: book.title
                }}));
            }} else {{
                console.log(JSON.stringify({{ success: false, error: 'Book slug not found.' }}));
            }}
        }} catch (err) {{
            console.log(JSON.stringify({{ success: false, error: err.message }}));
        }} finally {{
            await prisma.$disconnect();
        }}
    }}
    main();
    """
    
    try:
        # Run node inline script
        res = subprocess.run(
            ["node", "-e", node_code],
            cwd=backend_dir,
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True
        )
        data = json.loads(res.stdout.strip())
        return data
    except Exception as e:
        print(f"Failed to query database for book: {e}", file=sys.stderr)
        return {"success": False, "error": str(e)}

def ingest_pdf(pdf_path: str, book_slug: str, chapter_num: int):
    # 1. Resolve Book & Owner details
    print(f"Checking database for book slug '{book_slug}'...")
    book_info = lookup_book_by_slug(book_slug)
    if not book_info.get("success"):
        print(f"[ERROR] {book_info.get('error', 'Unknown database query error')}", file=sys.stderr)
        sys.exit(1)
        
    book_id = book_info["book_id"]
    owner_id = book_info["owner_id"]
    book_title = book_info["title"]
    print(f"Found Book: '{book_title}' (ID: {book_id}) owned by User (ID: {owner_id})")

    # 2. Verify PDF file exists
    if not os.path.exists(pdf_path):
        print(f"[ERROR] PDF file not found at '{pdf_path}'", file=sys.stderr)
        sys.exit(1)
        
    # 3. Extract text from PDF
    print(f"Extracting text from '{pdf_path}' using pypdf...")
    reader = PdfReader(pdf_path)
    total_pages = len(reader.pages)
    print(f"Total pages in PDF: {total_pages}")
    
    extracted_text = []
    for idx, page in enumerate(reader.pages):
        text = page.extract_text()
        if text:
            extracted_text.append(text)
        if (idx + 1) % 10 == 0 or (idx + 1) == total_pages:
            print(f"  Processed page {idx + 1}/{total_pages}...")
            
    full_text = "\n\n".join(extracted_text)
    if not full_text.strip():
        print("[ERROR] Extracted text is empty. The PDF might contain scanned images without OCR.", file=sys.stderr)
        sys.exit(1)
        
    print(f"Successfully extracted {len(full_text)} characters of text.")
    
    # 4. Run State Graph Pipeline
    print(f"Ingesting and segmenting text for Chapter {chapter_num} (this can take a moment)...")
    result = run_state_graph(full_text, book_id, chapter_num)
    
    if not result.get("success"):
        print(f"[ERROR] Ingestion pipeline failed: {result.get('errors')}", file=sys.stderr)
        sys.exit(1)
        
    print(f"[SUCCESS] State Graph completed. Extracted {result['chunks_count']} study cards/concepts.")
    print(f"Debug: payload keys = {list(result['payload'].keys()) if isinstance(result['payload'], dict) else type(result['payload'])}")
    
    # 5. Persist and index using Node script
    temp_json_path = os.path.join(os.path.dirname(pdf_path), "temp_ingest_payload.json")
    with open(temp_json_path, "w", encoding="utf-8") as f:
        json.dump(result["payload"], f, indent=2)
        
    script_dir = os.path.dirname(os.path.abspath(__file__))
    backend_dir = os.path.dirname(script_dir)
    persist_script = os.path.join(backend_dir, "scratch", "persist_payload.js")
    
    print("Calling database persistence script...")
    try:
        persist_res = subprocess.run(
            ["node", persist_script, owner_id, book_id, str(chapter_num), temp_json_path],
            cwd=backend_dir,
            capture_output=True,
            text=True,
            encoding="utf-8",
            check=True
        )
        sys.stdout.buffer.write(persist_res.stdout.encode('utf-8'))
        sys.stdout.flush()
        print("[SUCCESS] PDF Ingestion Completed successfully!")
    except subprocess.CalledProcessError as err:
        sys.stderr.buffer.write(f"[ERROR] Error during database persistence:\n{err.stderr}".encode('utf-8'))
        sys.stderr.flush()
    finally:
        # Clean up temp payload file
        if os.path.exists(temp_json_path):
            os.remove(temp_json_path)

if __name__ == "__main__":
    if len(sys.argv) < 4:
        print("Usage: python ingest_pdf.py <pdf_path> <book_slug> <chapter_num>")
        sys.exit(1)
        
    pdf_path = sys.argv[1]
    book_slug = sys.argv[2]
    chapter_num = int(sys.argv[3])
    
    ingest_pdf(pdf_path, book_slug, chapter_num)
