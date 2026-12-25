const webpack = require('webpack');
const process = require('process');

function overrideWebpack(config) {
    const fallback = config.resolve.fallback || {};
    Object.assign(fallback, {
        "zlib": require.resolve("browserify-zlib"),
        "stream": require.resolve("stream-browserify"),
        "buffer": require.resolve("buffer"),
        "process": require.resolve("process/browser"),
        "assert": require.resolve("assert"),
        "util": require.resolve("util"),
        "url": require.resolve("url"),
        "path": require.resolve("path-browserify"),
        "os": require.resolve("os-browserify/browser"),
        "constants": require.resolve("constants-browserify"),
    });
    config.resolve.fallback = fallback;

    // Add explicit alias for process/browser
    config.resolve.alias = {
        ...config.resolve.alias,
        'process/browser': require.resolve('process/browser'),
    };

    config.plugins = (config.plugins || []).concat([
        new webpack.ProvidePlugin({
            process: 'process/browser',
            Buffer: ['buffer', 'Buffer'],
        })
    ]);

    // Suppress source map warnings from dependencies
    config.ignoreWarnings = [/Failed to parse source map/];

    return config;
}

function overrideJest(config) {
    // The interface language depends on the device time zone (Spec 193), so tests must not depend on the machine.
    process.env.TZ = 'UTC';
    config.moduleNameMapper = Object.assign({}, config.moduleNameMapper, {
        '^axios$': require.resolve('axios'),
    });
    return config;
}

module.exports = {
    webpack: overrideWebpack,
    jest: overrideJest,
};
