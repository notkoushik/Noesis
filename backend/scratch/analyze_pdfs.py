import os
from pypdf import PdfReader

pdf_dir = r"E:\Update_myself\Probability_and_statics\PDF"

print("Analyzing PDFs in folder:")
print(pdf_dir)
print("-" * 60)

for filename in os.listdir(pdf_dir):
    if filename.endswith(".pdf"):
        path = os.path.join(pdf_dir, filename)
        size_mb = os.path.getsize(path) / (1024 * 1024)
        try:
            reader = PdfReader(path)
            num_pages = len(reader.pages)
            
            # Extract sample text from page 5 (or first page if fewer) to estimate word density
            sample_page = min(5, num_pages - 1) if num_pages > 1 else 0
            sample_text = reader.pages[sample_page].extract_text() or ""
            words_per_page_est = len(sample_text.split())
            
            print(f"File: {filename}")
            print(f"  Size: {size_mb:.2f} MB")
            print(f"  Pages: {num_pages}")
            print(f"  Est. Words/Page: {words_per_page_est}")
            print(f"  Est. Total Words: {num_pages * words_per_page_est:,}")
        except Exception as e:
            print(f"File: {filename} - Error reading: {e}")
        print("-" * 60)
