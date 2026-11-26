import "server-only";

export function RecoveryEmail({ link }: { link: string }) {
  return (
    <html lang="en">
      <body
        style={{
          color: "#252323",
          backgroundColor: "#faf8f5",
          fontFamily: "Arial, sans-serif",
          padding: 24,
        }}
      >
        <main
          style={{
            backgroundColor: "#fff",
            maxWidth: 520,
            margin: "0 auto",
            padding: 32,
          }}
        >
          <p style={{ color: "#722f43", fontWeight: 600 }}>Make My Marriage</p>
          <h1>Reset your password</h1>
          <p>
            Use this link to choose a new password for your organizer account.
            It expires 15 minutes after your request.
          </p>
          <p>
            <a
              href={link}
              style={{
                display: "inline-block",
                backgroundColor: "#722f43",
                color: "#fff",
                padding: "12px 18px",
                borderRadius: 6,
              }}
            >
              Reset password
            </a>
          </p>
          <p>
            You can ignore this email if you didn’t request a password reset.
          </p>
        </main>
      </body>
    </html>
  );
}
