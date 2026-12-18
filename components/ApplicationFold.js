export default function ApplicationFold({ title, children, style }) {
  return (
    <details className="application-fold mb-2" style={style}>
      <summary className="application-fold-summary">{title}</summary>
      <div className="application-fold-body">{children}</div>
    </details>
  );
}
