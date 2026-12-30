import type { ConnectorDefinition, PayloadField } from "../types";

export const LEGACY_OUTBOUND = ["smtp_email", "signed_webhook", "slack", "microsoft_teams", "jira", "servicenow"];

export const defaultPayloadFields = (c: ConnectorDefinition): PayloadField[] => c.payload_fields.map((f) => ({ ...f }));

export const withMandatory = (c: ConnectorDefinition, saved: PayloadField[]): PayloadField[] => {
  const locked = new Set(c.payload_fields.filter((f) => f.mandatory).map((f) => f.maps_to));
  const merged = saved.map((f) => (f.maps_to && locked.has(f.maps_to) ? { ...f, required: true, mandatory: true } : f));
  const have = new Set(merged.filter((f) => f.mandatory).map((f) => f.maps_to));
  return [...c.payload_fields.filter((f) => f.mandatory && !have.has(f.maps_to)).map((f) => ({ ...f })), ...merged];
};

export const connectorIcon = (category: string) =>
  category === "Cloud" ? "☁" : category === "Uptime" ? "◉" : category === "CI/CD" ? "⚙" : "⌁";
