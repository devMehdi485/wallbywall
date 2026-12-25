// Reads offered both on this page and to other agent sites, with one definition.
import { FACTS, Office } from "./office.js";

export const VISIT_INPUT = {
  type: "object", additionalProperties: false, required: ["projectCode", "date"],
  properties: {
    projectCode: { type: "string", minLength: 4, maxLength: 20, description: "Such as MUR-7K42." },
    date: { type: "string", format: "date", description: "Visit date as YYYY-MM-DD, at least two days ahead, not a Sunday." },
  },
};

export const READS = [
  {
    name: "get_visit_report",
    description: "Read the latest signed visit report of a project code: date, wall area in m², blocks and cement bags on site, ring beam, note. Changes nothing.",
    effect: "read",
    // The signed original goes back outside the text a model reads.
    slyData: { reads: [], writes: ["visit_report"] },
    inputSchema: { type: "object", additionalProperties: false, required: ["projectCode"], properties: { projectCode: { type: "string", minLength: 4, maxLength: 20, description: "Such as MUR-7K42." } } },
    execute: Office.report,
  },
  {
    name: "get_office_facts",
    description: "Read the office's price for a visit, the area it serves, its delays and what it measures. Changes nothing.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => ({ ...FACTS, today: new Date().toISOString().slice(0, 10) }),
  },
];
