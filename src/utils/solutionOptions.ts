import type { Opportunity, SolutionOption } from "../types";

type OpportunitySummary = Pick<Opportunity, "id"> & Partial<Pick<Opportunity,
  "possibleSolution" | "industry" | "difficulty"
>>;

/** Architecture discussion starters; intentionally contain no invented price or delivery estimate. */
export function getFallbackSolutionOptions(opportunity: OpportunitySummary): SolutionOption[] {
  const shared = {
    techStackSuggested: "Choose after discovery and compatibility review",
    oneTimeFee: null,
    subscriptionFee: null,
    consultingFee: null,
    timeToBuild: "Requires technical discovery",
    difficulty: opportunity.difficulty || "Medium",
    feasibilityScore: null
  } as const;

  return [
    {
      ...shared,
      id: `${opportunity.id}-opt-1`,
      rank: 1,
      title: "Scoped custom workflow",
      type: "custom",
      description: `Explore a tailored workflow only after confirming the problem, integrations, access, security needs, and support expectations. ${opportunity.possibleSolution || "No implementation scope has been verified yet."}`,
      pros: ["Can be shaped around a verified workflow", "Scope can be limited to the confirmed need"],
      cons: ["Requires technical discovery and a defined scope", "Ongoing support and operating costs need review"]
    },
    {
      ...shared,
      id: `${opportunity.id}-opt-2`,
      rank: 2,
      title: "Reusable product concept",
      type: "saas",
      description: `Consider a reusable product only if discovery confirms that multiple organizations share this problem and would adopt a common workflow in ${opportunity.industry || "this market"}.`,
      pros: ["Could serve more than one organization if demand is validated", "A common workflow may reduce one-off customization"],
      cons: ["Requires customer and willingness-to-pay validation", "Multi-tenant security, operations, and support must be scoped"]
    },
    {
      ...shared,
      id: `${opportunity.id}-opt-3`,
      rank: 3,
      title: "Integration or advisory engagement",
      type: "consulting",
      description: "First review the existing tools, permissions, data flow, and vendor requirements. Recommend integration or advisory work only after confirming compatibility and owner capacity.",
      pros: ["May reuse existing tools when they fit the need", "Can start with a limited discovery scope"],
      cons: ["Depends on vendor access, plan limits, and API availability", "Third-party changes can affect ongoing support"]
    }
  ];
}
