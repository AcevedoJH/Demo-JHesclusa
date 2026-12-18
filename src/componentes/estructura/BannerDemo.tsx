/**
 * Fixed notice shown ONLY in the local demo build (`npm run demo` compiles with NEXT_PUBLIC_DEMO_LOCAL=1).
 * It makes it impossible to mistake the demo for the real service.
 */
export function BannerDemo() {
  if (process.env.NEXT_PUBLIC_DEMO_LOCAL !== "1") return null;
  return (
    <div
      role="note"
      style={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 2147483000,
        background: "#b45309",
        color: "#fff",
        fontSize: 13,
        textAlign: "center",
        padding: "4px 8px",
      }}
    >
      Local demo · sample data only · nothing is sent · mailbox and sample accounts at{" "}
      <a href="/dev/correos" style={{ color: "#fff", textDecoration: "underline" }}>
        /dev/correos
      </a>
    </div>
  );
}
