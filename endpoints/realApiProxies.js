const isLocalSessionApi = url => {
    try {
        return ['localhost', '127.0.0.1', '::1'].includes(new URL(url).hostname);
    } catch {
        return false;
    }
};

const makeSessionProxyOptions = ({ url, apiKey }) => {
    return {
        target: `${url}`,
        headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            ...(isLocalSessionApi(url) ? { Authorization: apiKey } : { 'X-Api-Key': apiKey }),
        },
        changeOrigin: true,
        secure: false,
        rewrite: path => path.replace(/^\/api/, ''),
        configure: (proxy, _options) => {
            proxy.on('proxyReq', async (proxyReq, req, _res) => {
                console.log(
                    'Sending Request:',
                    req.method,
                    req.url,
                    ' => TO THE TARGET =>  ',
                    proxyReq.method,
                    proxyReq.protocol,
                    proxyReq.host,
                    proxyReq.path
                );
            });
        },
    };
};

export const realApiProxies = configs => {
    const { session } = configs;
    return {
        ['/api/authe/api/v1/sessions']: makeSessionProxyOptions(session),
    };
};
