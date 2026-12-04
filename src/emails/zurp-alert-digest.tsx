import {
  Body,
  Button,
  Column,
  Container,
  Head,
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
            width="48"
            height="48"
            alt="zurp"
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

        {digest.cards.map((card) => (
          <Section key={card.cardName} style={cardSection}>
            <Text style={cardName}>{card.cardName}</Text>
            {card.credits.map((credit) => (
              <Row key={credit.title} style={creditRow}>
                <Column>
                  <Text style={creditTitle}>{credit.title}</Text>
                </Column>
                <Column style={deadlineColumn}>
                  <Text style={deadline}>
                    {credit.endsOn} · {credit.daysLeft}d
                  </Text>
                </Column>
              </Row>
            ))}
          </Section>
        ))}

        <Section style={buttonSection}>
          <Button style={button} href={dashboardUrl}>
            Open zurp
          </Button>
        </Section>

        <Hr style={divider} />

        <Text style={footnote}>
          Unused amounts come from your synced transactions. Change or turn
          off the reminder for any credit on its row in zurp. To stop this
          weekly email,{" "}
          <Link href={settingsUrl} style={footnoteLink}>
            turn it off in Settings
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
  backgroundColor: "#0b1120",
  fontFamily: sans,
};

const container = {
  margin: "0 auto",
  padding: "40px 24px",
  maxWidth: "460px",
};

const logoSection = {
  textAlign: "center" as const,
  margin: "0 0 32px 0",
};

const logoImg = {
  margin: "0 auto",
  borderRadius: "10px",
};

const logo = {
  fontFamily: mono,
  fontSize: "24px",
  fontWeight: 700 as const,
  color: "#e2e8f0",
  letterSpacing: "-0.02em",
  textAlign: "center" as const,
  margin: "8px 0 0 0",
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
  color: "#e2e8f0",
  margin: "0 0 4px 0",
};

const noticeBody = {
  fontSize: "13px",
  lineHeight: "20px",
  color: "#94a3b8",
  margin: "0",
};

const cardSection = {
  margin: "0 0 24px 0",
};

const cardName = {
  fontFamily: mono,
  fontSize: "11px",
  fontWeight: 700 as const,
  letterSpacing: "0.12em",
  textTransform: "uppercase" as const,
  color: "#94a3b8",
  margin: "0 0 4px 0",
};

const creditRow = {
  borderTop: "1px solid #1e293b",
};

const creditTitle = {
  fontSize: "15px",
  lineHeight: "22px",
  color: "#e2e8f0",
  margin: "10px 0",
};

const deadlineColumn = {
  width: "110px",
  textAlign: "right" as const,
  verticalAlign: "top" as const,
};

const deadline = {
  fontFamily: mono,
  fontSize: "12px",
  lineHeight: "22px",
  color: "#94a3b8",
  margin: "10px 0",
};

const buttonSection = {
  textAlign: "center" as const,
  margin: "8px 0 28px 0",
};

const button = {
  backgroundColor: "#22d3ee",
  color: "#0b1120",
  fontFamily: sans,
  fontSize: "15px",
  fontWeight: 700 as const,
  textDecoration: "none",
  textAlign: "center" as const,
  display: "inline-block",
  padding: "13px 44px",
  borderRadius: "8px",
};

const divider = {
  borderColor: "#1e293b",
  borderTop: "1px solid #1e293b",
  margin: "0 0 20px 0",
};

const footnote = {
  fontSize: "12px",
  lineHeight: "20px",
  color: "#64748b",
  textAlign: "center" as const,
  margin: "0",
};

const footnoteLink = {
  color: "#94a3b8",
  textDecoration: "underline",
};
