import type { GroupRule, RuleCondition } from "../types";

export const RULE_FIELDS = ["source", "service", "severity", "title", "description", "status", "assignee", "labels."];

export const RULE_OPS: Record<string, string> = {
  equals: "is",
  not_equals: "is not",
  contains: "contains",
  starts_with: "starts with",
};

export const describeConditions = (c: RuleCondition[]) =>
  c.map((x) => `${x.field} ${RULE_OPS[x.op] || x.op} "${x.value}"`).join(" and ");

export const describeRule = (r: GroupRule) =>
  r.conditions.map((c) => `${c.field} ${RULE_OPS[c.op] || c.op} "${c.value}"`).join(" and ");
