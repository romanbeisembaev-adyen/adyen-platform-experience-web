/**
 * @vitest-environment node
 */
import { describe, expect, test } from 'vitest';
import { realApiProxies } from '../endpoints/realApiProxies';

const SESSION_ENDPOINT = '/api/authe/api/v1/sessions';

describe('realApiProxies', () => {
    test('uses Authorization for a local session backend', () => {
        const proxies = realApiProxies({
            session: {
                apiKey: 'Basic test-api-key',
                url: 'http://localhost:8080',
            },
        });

        expect(proxies[SESSION_ENDPOINT].headers).toMatchObject({
            Authorization: 'Basic test-api-key',
        });
    });

    test('uses X-Api-Key for a remote session backend', () => {
        const proxies = realApiProxies({
            session: {
                apiKey: 'test-api-key',
                url: 'https://test.adyen.com',
            },
        });

        expect(proxies[SESSION_ENDPOINT].headers).toMatchObject({
            'X-Api-Key': 'test-api-key',
        });
    });
});
