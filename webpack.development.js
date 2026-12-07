/* SPDX-FileCopyrightText: 2024 Tim Hegemann <hegemann@informatik.uni-wuerzburg.de>
 * SPDX-License-Identifier: CC0-1.0
 */

const { merge } = require('webpack-merge');
const common = require('./webpack.common.js');

module.exports = merge(common, {
    mode: 'development',
    devtool: 'inline-source-map',
    devServer: {
        host: '0.0.0.0',
        port: 5173,
        client: {
            logging: 'info',
            overlay: true,
        },
        compress: true,
        open: true,
        static: './build',
        proxy: [{
            context: ['/tiny-dblp/api'],
            target: 'http://127.0.0.1:8080',
            pathRewrite: { '^/tiny-dblp': '' },
        }],
    },
    stats: {
        errorDetails: true,
    },
});
