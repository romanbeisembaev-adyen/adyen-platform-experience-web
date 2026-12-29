import { GRANT_ACTION_CONFIGS } from '../constants';
import type { MissingActionsPollingConfig } from './polling';
import type { IGrantsResponse, IMissingAction, IMissingActionType } from '@integration-components/types';

const TOTAL_MISSING_ACTION_TYPES = Object.keys(GRANT_ACTION_CONFIGS).length;

export const getMissingActions = (grantsResponseData: IGrantsResponse | undefined, grantId: string, initialMissingActions: IMissingAction[]) => {
    const grant = grantsResponseData?.data?.find(grant => grant.id === grantId);
    return grant?.missingActions ?? initialMissingActions;
};

export const getMissingActionsMetadata = (missingActions: readonly IMissingAction[], completedActions: readonly IMissingActionType[]) => {
    const primaryAction = missingActions.find(action => !completedActions.includes(action.type));
    return {
        areActionsCompleted: primaryAction === undefined,
        primaryActionType: primaryAction?.type,
    };
};

export const shouldPollMissingActions = (missingActions: readonly IMissingAction[]) =>
    new Set(missingActions.map(action => action.type)).size < TOTAL_MISSING_ACTION_TYPES;

export const getNextPollingInterval = (
    missingActions: readonly IMissingAction[],
    pollCount: number,
    elapsedMs: number,
    { initialIntervalMs, backoffMultiplier, maxDurationMs }: MissingActionsPollingConfig
): number | undefined => {
    const nextIntervalMs = initialIntervalMs * Math.pow(backoffMultiplier, Math.max(0, pollCount));
    const willExceedDuration = elapsedMs + nextIntervalMs >= maxDurationMs;
    return !shouldPollMissingActions(missingActions) || willExceedDuration ? undefined : nextIntervalMs;
};
