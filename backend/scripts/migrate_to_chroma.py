import os
import sqlite3
import json
from langchain_chroma import Chroma
from langchain_huggingface import HuggingFaceEmbeddings

def run_migration():
    base_dir = os.path.dirname(os.path.abspath(__file__))
    db_path = os.path.join(os.path.dirname(base_dir), "notes.db")
    persist_directory = os.path.join(base_dir, "chroma_db")
    
    if not os.path.exists(db_path):
        print(f"Error: SQLite database not found at {db_path}")
        return

    print("Loading HuggingFace Embeddings model (all-MiniLM-L6-v2)...")
    embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
    
    print(f"Initializing ChromaDB at {persist_directory}...")
    vector_store = Chroma(
        persist_directory=persist_directory,
        embedding_function=embeddings
    )
    
    print("Connecting to SQLite to fetch chunks...")
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()
    
    cursor.execute("SELECT * FROM chunks")
    rows = cursor.fetchall()
    
    if not rows:
        print("No chunks found in the database. Nothing to migrate.")
        return
        
    print(f"Found {len(rows)} chunks. Indexing into ChromaDB...")
    
    documents = []
    metadatas = []
    ids = []
    
    for row in rows:
        # Avoid duplicate indexing if chunk already exists
        chunk_id = row["id"]
        
        # Prepare metadata for filtering
        try:
            tags = json.loads(row["tags"]) if row["tags"] else []
        except:
            tags = []
            
        metadata = {
            "id": chunk_id,
            "book_id": row["book_id"],
            "chapter_num": row["chapter_num"],
            "chunk_type": row["chunk_type"],
            # Chroma metadata values must be str, int, float or bool. Join tags as string.
            "tags_str": ", ".join(tags) 
        }
        
        documents.append(row["content"])
        metadatas.append(metadata)
        ids.append(chunk_id)

    # Batch add to avoid memory issues (add_texts handles batching internally, but let's just pass them all)
    print("Generating embeddings and saving to disk (this might take a minute)...")
    vector_store.add_texts(
        texts=documents,
        metadatas=metadatas,
        ids=ids
    )
    
    print(f"Successfully migrated {len(documents)} chunks to ChromaDB semantic vector store!")

if __name__ == "__main__":
    run_migration()
