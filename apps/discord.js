const path = require("node:path");
const {
    ClusterManager,
    ReClusterManager,
    AutoResharderManager
} = require("discord-hybrid-sharding");

const { token } = require("../legacy/config.js");
const { log } = require("@nexint/lumina/core/log.mjs");

let manager = null;

module.exports = {
    get manager() {
        return manager;
    },

    async execute() {
        manager = new ClusterManager(
            path.join(__dirname, "../legacy/bot.js"),
            {
                totalShards: "auto",
                totalClusters: 1,
                mode: "process",
                token
            }
        );

        manager.extend(new ReClusterManager());

        manager.extend(
            new AutoResharderManager({
                debug: false,
                ShardsPerCluster: "useManagerOption",
                MinGuildsPerShard: "auto",
                MaxGuildsPerShard: 2400,
                restartOptions: {
                    restartMode: "gracefulSwitch",
                    delay: 7000,
                    timeout: -1
                }
            })
        );

        manager.on("clusterCreate", cluster => {
            cluster.on("ready", () => {
                log.success(`Cluster ${cluster.id} ready.`);
            });

            cluster.on("death", () => {
                log.warn(`Cluster ${cluster.id} died.`);
            });
        });

        await manager.spawn({
            timeout: 120000
        });

        log.success("MikuBot cluster manager started.");
    },

    async refresh() {
        if (!manager) {
            await this.execute();
            return;
        }

        await manager.recluster.start({
            restartMode: "gracefulSwitch"
        });
    },

    async close() {
        if (!manager) return;

        manager.queue.stop();

        for (const cluster of manager.clusters.values()) {
            await cluster.kill({
                force: true
            });
        }

        manager.clusters.clear();
        manager.removeAllListeners();

        manager = null;
    }
};