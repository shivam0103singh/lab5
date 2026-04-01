from flask import Flask, request, jsonify
from flask_cors import CORS
import mysql.connector
import google.generativeai as genai
import os
import re

app = Flask(__name__)
CORS(app)

# Configure Gemini API
genai.configure(api_key=os.environ.get("GEMINI_API_KEY", "AIzaSyBqcngzczif1YbABzpe1e8fucInQNWG0B8"))
model = genai.GenerativeModel("gemini-2.0-flash")

# Database configuration
DB_CONFIG = {
    "host": "localhost",
    "user": "root",
    "password": "1234",
    "database": "analytics"
}

def get_db_connection():
    return mysql.connector.connect(**DB_CONFIG)

def get_table_schema():
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("DESCRIBE sales")
    schema = cursor.fetchall()
    cursor.close()
    conn.close()
    columns = [f"{col[0]} ({col[1]})" for col in schema]
    return "Table: sales\nColumns: " + ", ".join(columns)

def nl_to_sql(natural_query: str) -> str:
    schema = get_table_schema()
    prompt = f"""You are a SQL expert. Convert the natural language query to a valid MySQL SQL query.
    
Database Schema:
{schema}

Natural language query: {natural_query}

Rules:
- Return ONLY the SQL query, nothing else
- No markdown, no explanation, no backticks
- Use proper MySQL syntax
- Only use SELECT statements (no INSERT, UPDATE, DELETE)

SQL Query:"""
    
    response = model.generate_content(prompt)
    sql = response.text.strip()
    sql = re.sub(r'^```sql\s*', '', sql)
    sql = re.sub(r'\s*```$', '', sql)
    return sql.strip()

def generate_summary(query: str, results: list, sql: str) -> str:
    prompt = f"""Given a natural language query, the SQL used, and the results, write a brief 2-3 sentence summary.

Natural language query: {query}
SQL used: {sql}
Results: {results}

Write a concise, friendly summary of what was found:"""
    
    response = model.generate_content(prompt)
    return response.text.strip()

@app.route("/api/query", methods=["POST"])
def handle_query():
    data = request.get_json()
    natural_query = data.get("query", "").strip()
    
    if not natural_query:
        return jsonify({"error": "Query cannot be empty"}), 400
    
    try:
        # Convert NL to SQL
        sql_query = nl_to_sql(natural_query)
        
        # Execute SQL
        conn = get_db_connection()
        cursor = conn.cursor(dictionary=True)
        cursor.execute(sql_query)
        results = cursor.fetchall()
        cursor.close()
        conn.close()
        
        # Generate AI summary
        summary = generate_summary(natural_query, results, sql_query)
        
        return jsonify({
            "sql": sql_query,
            "results": results,
            "summary": summary,
            "row_count": len(results)
        })
    
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/schema", methods=["GET"])
def get_schema():
    try:
        schema = get_table_schema()
        return jsonify({"schema": schema})
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})

if __name__ == "__main__":
    app.run(debug=True, port=5000)
