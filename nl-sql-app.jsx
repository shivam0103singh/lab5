import { useState, useRef, useEffect } from "react";

const SAMPLE_DATA = [
  { id: 1, product_name: "Laptop",     revenue: 1200.00, sale_date: "2026-02-01", country: "Nigeria" },
  { id: 2, product_name: "Phone",      revenue:  800.00, sale_date: "2026-02-05", country: "India"   },
  { id: 3, product_name: "Tablet",     revenue:  300.00, sale_date: "2026-02-10", country: "Nigeria" },
  { id: 4, product_name: "Monitor",    revenue:  450.00, sale_date: "2026-02-12", country: "USA"     },
  { id: 5, product_name: "Keyboard",   revenue:   85.00, sale_date: "2026-02-14", country: "India"   },
  { id: 6, product_name: "Mouse",      revenue:   45.00, sale_date: "2026-02-15", country: "USA"     },
  { id: 7, product_name: "Headphones", revenue:  150.00, sale_date: "2026-02-18", country: "UK"      },
  { id: 8, product_name: "Webcam",     revenue:  120.00, sale_date: "2026-02-20", country: "Nigeria" },
  { id: 9, product_name: "SSD",        revenue:  200.00, sale_date: "2026-02-22", country: "India"   },
  { id: 10,product_name: "Router",     revenue:  170.00, sale_date: "2026-02-25", country: "UK"      },
];

const SCHEMA_INFO = `Table: sales
Columns: id (INT), product_name (VARCHAR), revenue (DECIMAL), sale_date (DATE), country (VARCHAR)
Sample data: ${JSON.stringify(SAMPLE_DATA.slice(0,3))}`;

const SUGGESTIONS = [
  "Show me all sales from India",
  "What is the total revenue by country?",
  "Which product has the highest revenue?",
  "Show sales from Nigeria sorted by revenue",
  "What are the top 3 most expensive products?",
  "Show all sales in February 2026",
];

function executeSQL(sql, data) {
  const s = sql.trim().toLowerCase().replace(/\s+/g, " ");
  let rows = [...data];

  // WHERE clause
  const whereMatch = s.match(/where (.+?)(?:order by|group by|limit|$)/);
  if (whereMatch) {
    const cond = whereMatch[1].trim();
    rows = rows.filter(row => {
      const country = cond.match(/country\s*=\s*['"]?(\w+)['"]?/i);
      const revGt    = cond.match(/revenue\s*>\s*([\d.]+)/i);
      const revLt    = cond.match(/revenue\s*<\s*([\d.]+)/i);
      let pass = true;
      if (country) pass = pass && row.country.toLowerCase() === country[1].toLowerCase();
      if (revGt)   pass = pass && row.revenue > parseFloat(revGt[1]);
      if (revLt)   pass = pass && row.revenue < parseFloat(revLt[1]);
      return pass;
    });
  }

  // GROUP BY country → aggregate
  if (s.includes("group by country")) {
    const grouped = {};
    rows.forEach(r => {
      if (!grouped[r.country]) grouped[r.country] = { country: r.country, total_revenue: 0, count: 0 };
      grouped[r.country].total_revenue += r.revenue;
      grouped[r.country].count += 1;
    });
    rows = Object.values(grouped).map(g => ({
      country: g.country,
      total_revenue: g.total_revenue.toFixed(2),
      count: g.count
    }));
  }

  // ORDER BY
  const orderMatch = s.match(/order by (\w+)\s*(asc|desc)?/);
  if (orderMatch) {
    const col = orderMatch[1];
    const dir = orderMatch[2] === "desc" ? -1 : 1;
    rows.sort((a, b) => {
      const av = a[col] ?? a["total_revenue"] ?? 0;
      const bv = b[col] ?? b["total_revenue"] ?? 0;
      return (parseFloat(av) - parseFloat(bv)) * dir || String(av).localeCompare(String(bv)) * dir;
    });
  }

  // LIMIT
  const limitMatch = s.match(/limit (\d+)/);
  if (limitMatch) rows = rows.slice(0, parseInt(limitMatch[1]));

  // SELECT columns
  const selectMatch = s.match(/^select (.+?) from/);
  if (selectMatch && selectMatch[1].trim() !== "*") {
    const cols = selectMatch[1].split(",").map(c => {
      const alias = c.match(/as\s+(\w+)/i);
      const col   = c.trim().split(/\s+/)[0].replace(/\w+\((\w+)\)/, "$1");
      return alias ? alias[1] : col;
    });
    if (!cols.includes("*")) {
      rows = rows.map(row => {
        const obj = {};
        cols.forEach(c => { if (row[c] !== undefined) obj[c] = row[c]; });
        return Object.keys(obj).length ? obj : row;
      });
    }
  }

  return rows;
}

async function callClaude(naturalQuery) {
  const prompt = `You are a SQL expert for a MariaDB database.

${SCHEMA_INFO}

Convert this natural language query to valid MySQL SQL:
"${naturalQuery}"

Respond with a JSON object only (no markdown, no explanation):
{
  "sql": "<the SQL SELECT query>",
  "summary": "<1-2 sentence friendly explanation of what this query does and what it found>"
}`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      messages: [{ role: "user", content: prompt }]
    })
  });
  const data = await res.json();
  const text = data.content.map(b => b.text || "").join("");
  const clean = text.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}

export default function App() {
  const [query, setQuery]       = useState("");
  const [loading, setLoading]   = useState(false);
  const [result, setResult]     = useState(null);
  const [error, setError]       = useState(null);
  const [history, setHistory]   = useState([]);
  const [showDB, setShowDB]     = useState(false);
  const inputRef = useRef(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  async function handleSubmit() {
    if (!query.trim() || loading) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const { sql, summary } = await callClaude(query);
      const rows = executeSQL(sql, SAMPLE_DATA);
      const res = { sql, summary, rows, query };
      setResult(res);
      setHistory(h => [res, ...h].slice(0, 5));
    } catch (e) {
      setError("Failed to process query. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  function useSuggestion(s) {
    setQuery(s);
    inputRef.current?.focus();
  }

  const cols = result?.rows?.[0] ? Object.keys(result.rows[0]) : [];

  return (
    <div style={{
      minHeight: "100vh",
      background: "#0a0e1a",
      fontFamily: "'Courier New', monospace",
      color: "#e2e8f0",
      padding: "0",
      margin: "0"
    }}>
      {/* Grid background */}
      <div style={{
        position: "fixed", inset: 0, zIndex: 0,
        backgroundImage: "linear-gradient(rgba(0,255,136,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,255,136,0.03) 1px, transparent 1px)",
        backgroundSize: "40px 40px"
      }} />

      <div style={{ position: "relative", zIndex: 1, maxWidth: 900, margin: "0 auto", padding: "32px 20px" }}>
        
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 10,
            background: "rgba(0,255,136,0.08)", border: "1px solid rgba(0,255,136,0.2)",
            borderRadius: 6, padding: "6px 16px", marginBottom: 16,
            fontSize: 12, color: "#00ff88", letterSpacing: 3, textTransform: "uppercase"
          }}>
            <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#00ff88", display: "inline-block", animation: "pulse 2s infinite" }} />
            MariaDB Connected · analytics.sales
          </div>
          <h1 style={{
            fontSize: 36, fontWeight: 900, margin: 0,
            color: "#fff", letterSpacing: -1,
            textShadow: "0 0 40px rgba(0,255,136,0.3)"
          }}>
            NL<span style={{ color: "#00ff88" }}>→</span>SQL
          </h1>
          <p style={{ color: "#64748b", margin: "8px 0 0", fontSize: 14 }}>
            Ask your database anything in plain English
          </p>
        </div>

        {/* Query Input */}
        <div style={{
          background: "rgba(255,255,255,0.03)", border: "1px solid rgba(255,255,255,0.08)",
          borderRadius: 12, padding: 20, marginBottom: 20
        }}>
          <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
            <div style={{ flex: 1, position: "relative" }}>
              <span style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "#00ff88", fontSize: 16 }}>›</span>
              <input
                ref={inputRef}
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleSubmit()}
                placeholder="e.g. Show me all sales from India..."
                style={{
                  width: "100%", background: "rgba(0,0,0,0.4)",
                  border: "1px solid rgba(0,255,136,0.2)", borderRadius: 8,
                  color: "#e2e8f0", padding: "12px 14px 12px 36px",
                  fontSize: 14, outline: "none", boxSizing: "border-box",
                  fontFamily: "inherit",
                  transition: "border-color 0.2s"
                }}
                onFocus={e => e.target.style.borderColor = "rgba(0,255,136,0.6)"}
                onBlur={e => e.target.style.borderColor = "rgba(0,255,136,0.2)"}
              />
            </div>
            <button
              onClick={handleSubmit}
              disabled={loading || !query.trim()}
              style={{
                background: loading ? "rgba(0,255,136,0.2)" : "#00ff88",
                color: loading ? "#00ff88" : "#0a0e1a",
                border: "none", borderRadius: 8,
                padding: "12px 24px", cursor: loading ? "not-allowed" : "pointer",
                fontWeight: 700, fontSize: 13, fontFamily: "inherit",
                letterSpacing: 1, transition: "all 0.2s",
                whiteSpace: "nowrap"
              }}
            >
              {loading ? "..." : "RUN"}
            </button>
          </div>

          {/* Suggestions */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {SUGGESTIONS.map((s, i) => (
              <button key={i} onClick={() => useSuggestion(s)} style={{
                background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 20, padding: "4px 12px", fontSize: 11, color: "#94a3b8",
                cursor: "pointer", fontFamily: "inherit", transition: "all 0.15s"
              }}
                onMouseEnter={e => { e.target.style.borderColor = "rgba(0,255,136,0.3)"; e.target.style.color = "#00ff88"; }}
                onMouseLeave={e => { e.target.style.borderColor = "rgba(255,255,255,0.08)"; e.target.style.color = "#94a3b8"; }}
              >{s}</button>
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div style={{
            background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)",
            borderRadius: 10, padding: "14px 18px", marginBottom: 20, color: "#f87171", fontSize: 14
          }}>⚠ {error}</div>
        )}

        {/* Loading */}
        {loading && (
          <div style={{
            background: "rgba(0,255,136,0.04)", border: "1px solid rgba(0,255,136,0.15)",
            borderRadius: 10, padding: "20px", marginBottom: 20, textAlign: "center"
          }}>
            <div style={{ color: "#00ff88", fontSize: 13, letterSpacing: 2 }}>PROCESSING QUERY...</div>
            <div style={{ color: "#475569", fontSize: 12, marginTop: 6 }}>Converting to SQL · Executing · Summarizing</div>
          </div>
        )}

        {/* Results */}
        {result && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            
            {/* AI Summary */}
            <div style={{
              background: "rgba(0,255,136,0.04)", border: "1px solid rgba(0,255,136,0.15)",
              borderRadius: 10, padding: 18
            }}>
              <div style={{ fontSize: 11, color: "#00ff88", letterSpacing: 2, marginBottom: 10, textTransform: "uppercase" }}>
                ◆ AI Summary
              </div>
              <p style={{ margin: 0, color: "#cbd5e1", fontSize: 14, lineHeight: 1.7 }}>{result.summary}</p>
            </div>

            {/* Generated SQL */}
            <div style={{
              background: "rgba(0,0,0,0.4)", border: "1px solid rgba(255,255,255,0.08)",
              borderRadius: 10, padding: 18
            }}>
              <div style={{ fontSize: 11, color: "#64748b", letterSpacing: 2, marginBottom: 10, textTransform: "uppercase", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span>⌘ Generated SQL</span>
                <span style={{ color: "#00ff88" }}>{result.rows.length} row{result.rows.length !== 1 ? "s" : ""}</span>
              </div>
              <pre style={{
                margin: 0, color: "#a5f3c0", fontSize: 13,
                overflowX: "auto", whiteSpace: "pre-wrap", wordBreak: "break-all",
                background: "rgba(0,0,0,0.3)", padding: 12, borderRadius: 6,
                border: "1px solid rgba(0,255,136,0.1)"
              }}>{result.sql}</pre>
            </div>

            {/* Table */}
            {result.rows.length > 0 ? (
              <div style={{
                background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 10, overflow: "hidden"
              }}>
                <div style={{ padding: "14px 18px", borderBottom: "1px solid rgba(255,255,255,0.06)", fontSize: 11, color: "#64748b", letterSpacing: 2, textTransform: "uppercase" }}>
                  ▤ Query Results
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ background: "rgba(0,255,136,0.05)" }}>
                        {cols.map(c => (
                          <th key={c} style={{
                            padding: "10px 16px", textAlign: "left",
                            fontSize: 11, color: "#00ff88", letterSpacing: 1,
                            textTransform: "uppercase", borderBottom: "1px solid rgba(0,255,136,0.1)",
                            fontWeight: 700
                          }}>{c}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {result.rows.map((row, i) => (
                        <tr key={i} style={{
                          borderBottom: "1px solid rgba(255,255,255,0.04)",
                          background: i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.01)",
                          transition: "background 0.1s"
                        }}
                          onMouseEnter={e => e.currentTarget.style.background = "rgba(0,255,136,0.04)"}
                          onMouseLeave={e => e.currentTarget.style.background = i % 2 === 0 ? "transparent" : "rgba(255,255,255,0.01)"}
                        >
                          {cols.map(c => (
                            <td key={c} style={{
                              padding: "10px 16px", fontSize: 13, color: "#cbd5e1"
                            }}>
                              {typeof row[c] === "number" && c.includes("revenue")
                                ? `$${Number(row[c]).toLocaleString("en-US", { minimumFractionDigits: 2 })}`
                                : String(row[c] ?? "")}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div style={{
                background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.08)",
                borderRadius: 10, padding: 24, textAlign: "center", color: "#475569", fontSize: 13
              }}>No results found.</div>
            )}
          </div>
        )}

        {/* DB Viewer */}
        <div style={{ marginTop: 32 }}>
          <button onClick={() => setShowDB(!showDB)} style={{
            background: "transparent", border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 8, padding: "8px 16px", color: "#64748b", cursor: "pointer",
            fontSize: 12, fontFamily: "inherit", letterSpacing: 1
          }}>
            {showDB ? "▲" : "▼"} VIEW DATABASE TABLE
          </button>

          {showDB && (
            <div style={{
              marginTop: 12, background: "rgba(0,0,0,0.5)",
              border: "1px solid rgba(255,255,255,0.06)", borderRadius: 10, overflow: "hidden"
            }}>
              <div style={{ padding: "12px 18px", background: "rgba(0,0,0,0.3)", fontSize: 11, color: "#475569", letterSpacing: 2 }}>
                SELECT * FROM analytics.sales;
              </div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ background: "rgba(255,255,255,0.03)" }}>
                      {["id","product_name","revenue","sale_date","country"].map(c => (
                        <th key={c} style={{ padding: "8px 14px", textAlign: "left", fontSize: 11, color: "#64748b", letterSpacing: 1, textTransform: "uppercase", borderBottom: "1px solid rgba(255,255,255,0.05)" }}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {SAMPLE_DATA.map((row, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid rgba(255,255,255,0.03)" }}>
                        <td style={{ padding: "8px 14px", fontSize: 12, color: "#475569" }}>{row.id}</td>
                        <td style={{ padding: "8px 14px", fontSize: 12, color: "#cbd5e1" }}>{row.product_name}</td>
                        <td style={{ padding: "8px 14px", fontSize: 12, color: "#a5f3c0" }}>${row.revenue.toFixed(2)}</td>
                        <td style={{ padding: "8px 14px", fontSize: 12, color: "#94a3b8" }}>{row.sale_date}</td>
                        <td style={{ padding: "8px 14px", fontSize: 12, color: "#94a3b8" }}>{row.country}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* History */}
        {history.length > 1 && (
          <div style={{ marginTop: 24 }}>
            <div style={{ fontSize: 11, color: "#475569", letterSpacing: 2, marginBottom: 10, textTransform: "uppercase" }}>Recent Queries</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {history.slice(1).map((h, i) => (
                <button key={i} onClick={() => { setQuery(h.query); setResult(h); }} style={{
                  background: "rgba(255,255,255,0.02)", border: "1px solid rgba(255,255,255,0.06)",
                  borderRadius: 8, padding: "8px 14px", textAlign: "left", cursor: "pointer",
                  color: "#64748b", fontSize: 12, fontFamily: "inherit", transition: "all 0.15s"
                }}
                  onMouseEnter={e => e.target.style.borderColor = "rgba(0,255,136,0.2)"}
                  onMouseLeave={e => e.target.style.borderColor = "rgba(255,255,255,0.06)"}
                >
                  › {h.query} <span style={{ color: "#334155" }}>({h.rows.length} rows)</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <style>{`
          @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
          input::placeholder { color: #334155; }
          * { box-sizing: border-box; }
          ::-webkit-scrollbar { width: 6px; height: 6px; }
          ::-webkit-scrollbar-track { background: transparent; }
          ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 3px; }
        `}</style>
      </div>
    </div>
  );
}
