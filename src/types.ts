export interface SolutionOption {
  id: string;
  rank: number; // e.g., 1, 2, 3
  title: string;
  type: 'automation' | 'mvp' | 'integration' | 'consulting' | 'custom' | 'saas';
  description: string;
  techStackSuggested: string;
  oneTimeFee: number | null;
  subscriptionFee: number | null;
  consultingFee: number | null;
  timeToBuild: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  feasibilityScore: number | null;
  pros: string[];
  cons: string[];
}

export interface Opportunity {
  id: string;
  title: string;
  author: string;
  sourcePlatform: string; // e.g., "Reddit", "Hacker News", "GitHub", "Niche Forum", "Local Business"
  sourceUrl: string;
  timestamp: string;
  
  // The 13 required components of an Opportunity Card
  problemSummary: string;
  originalSourceLink: string; // duplicate of sourceUrl or specific thread
  whoIsExperiencing: string;
  industry: string;
  evidence: string;
  painLevel: 'High' | 'Medium' | 'Low';
  painLevelExplanation: string;
  frequency: string;
  currentSolutions: string;
  possibleSolution: string;
  mvpIdea: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  difficultyExplanation: string;
  willingnessToPay: string;
  opportunityScore: number; // 0 - 100

  // Relationship & Engagement System
  responseDraft: string;
  suggestedQuestions: string[];
  valueAdditionIdeas: string[];
  
  // Post Classification (Help Seeker vs Solution Sharer vs Noise)
  classification?: 'help_seeker' | 'solution_sharer' | 'noise' | 'contract_opportunity';
  contractDetails?: {
    employmentType: string;
    location: string;
    compensation: string;
    applicationUrl: string;
    postedAt: string;
  };
  
  // Personal Lead Tracking & CRM
  status: 'New' | 'Saved' | 'Contacted' | 'Replied' | 'In Discussion' | 'Potential Product' | 'Archived';
  notes: string;
  followUpDate?: string; // ISO string or YYYY-MM-DD
  contactedDate?: string;
  contactEmail?: string;
  contactPhone?: string;
  lastInteraction?: string;
  estimatedDealValue?: number;

  // Autonomous Deep Business Research & News Signals
  companyResearch?: {
    newsSignals?: string[];
    employeePainPoints?: string[];
    icebreakers?: string[];
    keyTechStack?: string[];
    companySize?: string;
    recentEvents?: string;
    researchedAt?: string;
  };

  // Follow-up Sequence Engine
  followUpSequences?: {
    id: string;
    step: number;
    type: 'Email' | 'Call' | 'LinkedIn';
    subject: string;
    body: string;
    scheduledDate: string;
    sent: boolean;
  }[];

  // Discussion concepts. Pricing and delivery estimates require verified owner input.
  solutionOptions?: SolutionOption[];
  fullPostText?: string;

  // Gmail engagement sync fields
  gmailThreadId?: string;
  gmailMessageId?: string;
  gmailSentTo?: string;
  gmailLastSynced?: string;

  // Verified Outreach Proof & Screenshot Audit
  outreachProof?: {
    platform: string;
    recipient: string;
    messageText: string;
    sentAt: string;
    screenshotUrl?: string;
  };
}

export interface Stats {
  totalDiscovered: number;
  saved: number;
  contacted: number;
  inDiscussion: number;
  productIdeas: number;
  followupsPending: number;
}

export interface AwarenessCampaignPost {
  id: string;
  targetPlatform: 'Reddit' | 'LinkedIn' | 'Facebook' | 'Quora' | 'Discourse';
  communityName: string;
  communityUrl: string;
  topicHook: string;
  angle: string;
  postTitle: string;
  postBody: string;
  callToAction: string;
  landingPageUrl: string;
  status: 'draft' | 'posted' | 'archived';
  createdAt: string;
}
