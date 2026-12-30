import { previewMapping } from "../connectorMapping";
import type { AppModel } from "../hooks/useRelayOps";

/** Returns the render helper "renderPreview" bound to the application model. */
export function makeRenderPreview(m: AppModel) {
  const { configValues, editingConnector, payloadFields, previewText } = m;
  const renderPreview = () => {
    if (!editingConnector) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(previewText);
    } catch {
      return <div className="preview-error">This is not valid JSON yet.</div>;
    }
    const r = previewMapping(payloadFields, editingConnector.severity_map, parsed, configValues, editingConnector.key);
    return (
      <div className="preview-result">
        <table className="preview-table">
          <tbody>
            {(["dedup_key", "title", "description", "severity", "source", "service", "status", "url"] as const).map(
              (k) => (
                <tr key={k}>
                  <th>{k.replace("_", " ")}</th>
                  <td>{r.relay[k] || <em>empty</em>}</td>
                </tr>
              ),
            )}
          </tbody>
        </table>
        {r.missing.length > 0 && (
          <div className="preview-error">
            Required fields not found in this payload: {r.missing.map((m) => m.path).join(", ")}
          </div>
        )}
        {r.notes.map((n, i) => (
          <div className="preview-note" key={i}>
            {n}
          </div>
        ))}
        {!r.missing.length && <div className="preview-ok">All required fields were found in this payload.</div>}
      </div>
    );
  };
  return renderPreview;
}
