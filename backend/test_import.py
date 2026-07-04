import os
import sys
# Remove GEMINI_API_KEY from env if it exists
if 'GEMINI_API_KEY' in os.environ:
    del os.environ['GEMINI_API_KEY']

try:
    from app.routes import assessment
    print("Import successful")
except Exception as e:
    print(f"Import failed: {e}")
