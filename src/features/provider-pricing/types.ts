export type ProviderPricingRuleType = "RECURRING_WEEKLY" | "SPECIFIC_DATE";

export type ProviderPricingAdjustmentType =
	| "PERCENTAGE"
	| "FIXED_AMOUNT"
	| "OVERRIDE_RATE";

export type ProviderPricingRule = {
	ruleId: string;
	spaceId: string;
	name: string;
	ruleType: ProviderPricingRuleType | string;
	daysOfWeek: number[];
	specificDate: string | null;
	startsOn: string | null;
	endsOn: string | null;
	adjustmentType: ProviderPricingAdjustmentType | string;
	adjustmentValue: number;
	priority: number;
	isActive: boolean;
};

export type ProviderPricingRuleRequest = {
	name: string;
	ruleType: ProviderPricingRuleType;
	daysOfWeek?: number[] | null;
	specificDate?: string | null;
	startsOn?: string | null;
	endsOn?: string | null;
	adjustmentType: ProviderPricingAdjustmentType;
	adjustmentValue: number;
	priority: number;
	isActive: boolean;
};
