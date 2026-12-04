import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from "@react-email/components";
import * as React from "react";
import type { AlertDigest } from "@/lib/alerts/digest";

interface ZurpAlertDigestEmailProps {
  digest: AlertDigest;
  dashboardUrl: string;
  settingsUrl: string;
}

const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/**
 * The Monday deadline list: the largest unused credits about to end, a
 * count of the rest, and one button. Each credit links to its page,
 * where one tap marks it used.
 */
export const ZurpAlertDigestEmail = ({
  digest,
  dashboardUrl,
  settingsUrl,
}: ZurpAlertDigestEmailProps) => (
  <Html>
    <Head />
    <Preview>{digest.subject}</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={logoSection}>
          <Img
            src="https://zurp.io/zurp-logo-1024.png"
            width="40"
            height="40"
            alt=""
            style={logoImg}
          />
          <Text style={logo}>zurp</Text>
        </Section>

        {digest.connections.map((c) => (
          <Section key={c.title} style={notice}>
            <Text style={noticeTitle}>{c.title}</Text>
            <Text style={noticeBody}>{c.body}</Text>
          </Section>
        ))}

        {digest.count > 0 && (
          <>
            <Heading as="h1" style={headline}>
              {digest.headline}
            </Heading>
            <Text style={summary}>{digest.summary}</Text>

            <Section style={list}>
              {digest.credits.map((credit) => (
                <Row key={`${credit.cardName}:${credit.name}`} style={creditRow}>
                  <Column>
                    <Text style={creditName}>
                      {credit.url ? (
                        <Link href={credit.url} style={creditLink}>
                          {credit.name}
                        </Link>
                      ) : (
                        credit.name
                      )}
                    </Text>
                    <Text style={creditMeta}>
                      {credit.cardName} · ends {credit.endsOn}
                    </Text>
                  </Column>
                  <Column style={amountColumn}>
                    <Text style={amount}>{usd(credit.amount)}</Text>
                  </Column>
                </Row>
              ))}
              {digest.more && (
                <Text style={moreLine}>
                  Plus {digest.more.count} smaller {digest.more.count === 1 ? "credit" : "credits"} worth{" "}
                  {usd(digest.more.amount)}.
                </Text>
              )}
            </Section>

            <Text style={hint}>Already used one? Open it and tap &ldquo;I used it&rdquo;.</Text>
          </>
        )}

        <Section style={buttonSection}>
          <Button style={button} href={dashboardUrl}>
            {digest.more ? `See all ${digest.count} in zurp` : "Open zurp"}
          </Button>
        </Section>

        <Hr style={divider} />

        <Text style={footnote}>
          Sent on Mondays, and only when a credit is about to go unused.{" "}
          <Link href={settingsUrl} style={footnoteLink}>
            Turn it off in Settings
          </Link>
          .
        </Text>
      </Container>
    </Body>
  </Html>
);

export default ZurpAlertDigestEmail;

const sans =
  "'DM Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
const mono = "'Space Mono', 'Courier New', monospace";

const main = {
  backgroundColor: "#0a0e17",
  fontFamily: sans,
};

const container = {
  margin: "0 auto",
  padding: "32px 24px 40px",
  maxWidth: "480px",
};

const logoSection = {
  margin: "0 0 28px 0",
};

const logoImg = {
  borderRadius: "8px",
  display: "inline-block",
  verticalAlign: "middle",
};

const logo = {
  fontFamily: mono,
  fontSize: "20px",
  fontWeight: 700 as const,
  color: "#f0f2f5",
  letterSpacing: "-0.02em",
  display: "inline-block",
  verticalAlign: "middle",
  margin: "0 0 0 10px",
};

const notice = {
  border: "1px solid #7f1d1d",
  borderRadius: "8px",
  padding: "12px 16px",
  margin: "0 0 24px 0",
};

const noticeTitle = {
  fontSize: "14px",
  fontWeight: 600 as const,
  color: "#f0f2f5",
  margin: "0 0 4px 0",
};

const noticeBody = {
  fontSize: "13px",
  lineHeight: "20px",
  color: "#a9b6cc",
  margin: "0",
};

const headline = {
  fontFamily: sans,
  fontSize: "26px",
  lineHeight: "32px",
  fontWeight: 700 as const,
  letterSpacing: "-0.01em",
  color: "#f0f2f5",
  margin: "0 0 8px 0",
};

const summary = {
  fontSize: "15px",
  lineHeight: "22px",
  color: "#a9b6cc",
  margin: "0 0 16px 0",
};

const list = {
  margin: "0 0 4px 0",
};

const creditRow = {
  borderTop: "1px solid #1e293b",
};

const creditName = {
  fontSize: "15px",
  lineHeight: "22px",
  fontWeight: 600 as const,
  color: "#f0f2f5",
  margin: "10px 0 0 0",
};

const creditLink = {
  color: "#f0f2f5",
  textDecoration: "underline",
};

const creditMeta = {
  fontSize: "12px",
  lineHeight: "18px",
  color: "#8fa0bd",
  margin: "0 0 10px 0",
};

const amountColumn = {
  width: "90px",
  textAlign: "right" as const,
  verticalAlign: "middle" as const,
};

const amount = {
  fontFamily: mono,
  fontSize: "16px",
  fontWeight: 700 as const,
  color: "#f0f2f5",
  margin: "0",
};

const moreLine = {
  borderTop: "1px solid #1e293b",
  fontSize: "14px",
  lineHeight: "20px",
  color: "#8fa0bd",
  margin: "0",
  padding: "12px 0 0 0",
};

const hint = {
  fontSize: "13px",
  lineHeight: "20px",
  color: "#8fa0bd",
  margin: "16px 0 0 0",
};

const buttonSection = {
  margin: "24px 0 28px 0",
};

const button = {
  backgroundColor: "#22d3ee",
  color: "#06202a",
  fontFamily: sans,
  fontSize: "15px",
  fontWeight: 700 as const,
  textDecoration: "none",
  display: "inline-block",
  padding: "13px 28px",
  borderRadius: "10px",
};

const divider = {
  borderColor: "#1e293b",
  borderTop: "1px solid #1e293b",
  margin: "0 0 16px 0",
};

const footnote = {
  fontSize: "12px",
  lineHeight: "20px",
  color: "#8fa0bd",
  margin: "0",
};

const footnoteLink = {
  color: "#a9b6cc",
  textDecoration: "underline",
};
