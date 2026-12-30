import type { ChannelDef } from "../types";

export const roles = ["owner", "admin", "responder", "integration", "viewer"];

export const CHANNELS: ChannelDef[] = [
  {
    key: "email",
    label: "E-mail",
    type: "email",
    placeholder: "oncall@example.com",
    deliverable: true,
    hint: "Sent through SMTP",
  },
  {
    key: "mobile",
    label: "Mobile",
    type: "tel",
    placeholder: "+14155550123",
    deliverable: false,
    hint: "Stored contact only",
  },
  {
    key: "phone",
    label: "Phone",
    type: "tel",
    placeholder: "+14155550124",
    deliverable: false,
    hint: "Stored contact only",
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    type: "tel",
    placeholder: "+14155550125",
    deliverable: false,
    hint: "Stored contact only",
  },
  {
    key: "slack",
    label: "Slack",
    type: "url",
    placeholder: "https://hooks.slack.com/services/T000/B000/XXXX",
    deliverable: true,
    hint: "Slack incoming webhook URL",
  },
  {
    key: "discord",
    label: "Discord",
    type: "url",
    placeholder: "https://discord.com/api/webhooks/ID/TOKEN",
    deliverable: true,
    hint: "Discord webhook URL",
  },
  {
    key: "webhook",
    label: "Signed webhook",
    type: "url",
    placeholder: "https://hooks.example.com/alert",
    deliverable: true,
    hint: "HMAC-signed HTTPS POST",
  },
];

export const ROLE_HELP: Record<string, string> = {
  owner: "Everything, including roles and permissions",
  admin: "Manage people, routes, schedules, and connections",
  responder: "Handle relays: acknowledge, assign, resolve",
  viewer: "Read only",
};

export const MODE_LABEL: Record<string, string> = { off: "Off", dry_run: "Dry run", active: "Active" };

export const OUTCOME_LABEL: Record<string, string> = {
  applied: "Applied",
  would_apply: "Would apply (dry run)",
  skipped: "Skipped",
  failed: "Failed",
  reverted: "Reverted",
};

export const channelLabel = (key: string) => CHANNELS.find((c) => c.key === key)?.label || key;
