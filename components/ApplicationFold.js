export default function ApplicationFold({ title, children }) {
  return (
    <details className="application-fold mb-2">
      <summary className="application-fold-summary">{title}</summary>
      <div className="application-fold-body">{children}</div>
    </details>
  );
}
