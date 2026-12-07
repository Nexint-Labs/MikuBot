const express = require("express");
const { port } = require("../legacy/config.js");
const { log } = require("@nexint/lumina/core/log.mjs");

let server = null;

module.exports = {
    async execute() {
        const app = express();

        app.get("/", (req, res) => {
            res.json({
                name: "Backend",
                description: "This is the backend for MikuBot.",
                content: null,
                refreshDate: Date.now()
            });
        });

        app.get("/status", (req, res) => {
            res.json({
                name: "Status",
                description: "The status page of Mikubot.",
                content: {
                    status: 1
                },
                refreshDate: Date.now()
            });
        });

        await new Promise((resolve, reject) => {
            server = app.listen(port, resolve);
            server.once("error", reject);
        });

        log.success(`MikuBot backend listening on port ${port}.`);
    },

    async close() {
        if (!server) return;

        await new Promise((resolve, reject) => {
            server.close(error => {
                if (error) {
                    reject(error);
                    return;
                }

                resolve();
            });
        });

        server = null;
    }
};