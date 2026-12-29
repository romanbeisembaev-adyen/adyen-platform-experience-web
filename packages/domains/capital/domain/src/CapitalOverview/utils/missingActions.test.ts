import { describe, expect, test } from 'vitest';
import type { IGrantsResponse } from '@integration-components/types';
import { ACTIONS_LOAN, ALL_ACTIONS_LOAN, SINGLE_ACTION_LOAN } from '../../../../mocks/mock-data';
import { getMissingActions, getMissingActionsMetadata, getNextPollingInterval, shouldPollMissingActions } from './missingActions';

const pollingConfig = {
    initialIntervalMs: 100,
    backoffMultiplier: 2,
    maxDurationMs: 500,
};

describe('getMissingActions', () => {
    const initialActions = SINGLE_ACTION_LOAN.missingActions!;

    test('returns missing actions for the provided grant id', () => {
        const response: IGrantsResponse = { data: [ACTIONS_LOAN] };
        const id = ACTIONS_LOAN.id;
        expect(getMissingActions(response, id, initialActions)).toEqual(ACTIONS_LOAN.missingActions);
    });

    test('returns initial missing actions when there is no grant that matches the provided id', () => {
        const response: IGrantsResponse = { data: [ACTIONS_LOAN] };
        const id = 'id';
        expect(getMissingActions(undefined, id, initialActions)).toEqual(initialActions);
        expect(getMissingActions(response, id, initialActions)).toEqual(initialActions);
    });
});

describe('getMissingActionsMetadata', () => {
    const actions = ACTIONS_LOAN.missingActions!;

    test('marks the first incomplete action as primary action', () => {
        expect(getMissingActionsMetadata(actions, [])).toEqual({ areActionsCompleted: false, primaryActionType: 'AnaCredit' });
        expect(getMissingActionsMetadata(actions, ['AnaCredit'])).toEqual({ areActionsCompleted: false, primaryActionType: 'signToS' });
    });

    test('marks actions as completed when there is no missing action left', () => {
        expect(getMissingActionsMetadata(actions, ['AnaCredit', 'signToS'])).toEqual({
            areActionsCompleted: true,
            primaryActionType: undefined,
        });
    });

    test('prioritizes signToS before signMandate and marks completed once both are finished', () => {
        const actionsWithMandate = [{ type: 'signToS' as const }, { type: 'signMandate' as const }];
        expect(getMissingActionsMetadata(actionsWithMandate, [])).toEqual({ areActionsCompleted: false, primaryActionType: 'signToS' });
        expect(getMissingActionsMetadata(actionsWithMandate, ['signToS'])).toEqual({
            areActionsCompleted: false,
            primaryActionType: 'signMandate',
        });
        expect(getMissingActionsMetadata(actionsWithMandate, ['signToS', 'signMandate'])).toEqual({
            areActionsCompleted: true,
            primaryActionType: undefined,
        });
    });

    test('handles all 3 actions (AnaCredit, signMandate, signToS) and promotes the next incomplete action', () => {
        const allActions = ALL_ACTIONS_LOAN.missingActions!;
        expect(getMissingActionsMetadata(allActions, [])).toEqual({ areActionsCompleted: false, primaryActionType: 'AnaCredit' });
        expect(getMissingActionsMetadata(allActions, ['AnaCredit'])).toEqual({ areActionsCompleted: false, primaryActionType: 'signMandate' });
        expect(getMissingActionsMetadata(allActions, ['signToS', 'signMandate'])).toEqual({
            areActionsCompleted: false,
            primaryActionType: 'AnaCredit',
        });
        expect(getMissingActionsMetadata(allActions, ['AnaCredit', 'signMandate'])).toEqual({
            areActionsCompleted: false,
            primaryActionType: 'signToS',
        });
        expect(getMissingActionsMetadata(allActions, ['AnaCredit', 'signMandate', 'signToS'])).toEqual({
            areActionsCompleted: true,
            primaryActionType: undefined,
        });
    });
});

describe('shouldPollMissingActions', () => {
    test('enables polling until all 3 unique action types are present', () => {
        expect(shouldPollMissingActions([])).toBe(true);
        expect(shouldPollMissingActions(SINGLE_ACTION_LOAN.missingActions!)).toBe(true);
        expect(shouldPollMissingActions(ACTIONS_LOAN.missingActions!)).toBe(true);
        expect(shouldPollMissingActions([{ type: 'signToS' }, { type: 'signToS' }, { type: 'signMandate' }])).toBe(true);
        expect(shouldPollMissingActions(ALL_ACTIONS_LOAN.missingActions!)).toBe(false);
    });
});

describe('getNextPollingInterval', () => {
    const singleAction = SINGLE_ACTION_LOAN.missingActions!;
    const twoActions = ACTIONS_LOAN.missingActions!;
    const allThreeActions = ALL_ACTIONS_LOAN.missingActions!;

    test('returns polling interval by applying exponential backoff while fewer than 3 actions are found', () => {
        expect(getNextPollingInterval(singleAction, -1, 0, pollingConfig)).toBe(100);
        expect(getNextPollingInterval(singleAction, 1, 100, pollingConfig)).toBe(200);
        expect(getNextPollingInterval(twoActions, 0, 0, pollingConfig)).toBe(100);
    });

    test('returns no interval when all 3 actions are found or the duration limit is reached', () => {
        expect(getNextPollingInterval(allThreeActions, 0, 0, pollingConfig)).toBeUndefined();
        expect(getNextPollingInterval(singleAction, 2, 100, pollingConfig)).toBeUndefined();
    });
});
