import { endpoints } from "@/services/endpoints";
import { httpClient } from "@/services/httpClient";
import type {
	ProviderPricingRule,
	ProviderPricingRuleRequest,
} from "../types";

export async function listMyProviderSpacePricingRules(spaceId: string) {
	const response = await httpClient.get<ProviderPricingRule[]>(
		`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/pricing-rules`,
	);
	return response.data;
}

export async function createMyProviderSpacePricingRule(
	spaceId: string,
	input: ProviderPricingRuleRequest,
) {
	const response = await httpClient.post<ProviderPricingRule>(
		`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/pricing-rules`,
		input,
	);
	return response.data;
}

export async function updateMyProviderSpacePricingRule(
	spaceId: string,
	ruleId: string,
	input: ProviderPricingRuleRequest,
) {
	const response = await httpClient.put<ProviderPricingRule>(
		`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/pricing-rules/${encodeURIComponent(ruleId)}`,
		input,
	);
	return response.data;
}

export async function deleteMyProviderSpacePricingRule(
	spaceId: string,
	ruleId: string,
) {
	await httpClient.delete(
		`${endpoints.provider.spaces}/${encodeURIComponent(spaceId)}/pricing-rules/${encodeURIComponent(ruleId)}`,
	);
}
