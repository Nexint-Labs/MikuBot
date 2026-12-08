const trackers = Object.create(null);

const trackSpam = function (msg, config) {
    const key = `${msg.guildId}:${msg.author.id}`;

    const now = Date.now();
    const timestamp = msg.createdTimestamp;
    const window = config.window * 1000;

    if (!trackers[key]) {
        trackers[key] = {
            timestamps: [],
            lastSeen: now,
            lastWarn: null,
            latestTimestamp: timestamp,
            logged: false
        };
    }

    const tracker = trackers[key];

    tracker.latestTimestamp = Math.max(
        tracker.latestTimestamp,
        timestamp
    );

    tracker.lastSeen = now;

    const cutoff = tracker.latestTimestamp - window;

    tracker.timestamps = tracker.timestamps.filter(
        time => time > cutoff
    );

    // Ignore delayed messages outside the detection window.
    if (timestamp <= cutoff) {
        return {
            count: tracker.timestamps.length,
            log: false,
            delete: false,
            warn: false
        };
    }

    if (tracker.timestamps.length < config.log) {
        tracker.logged = false;
    }

    tracker.timestamps.push(timestamp);

    // Handle messages processed out of order.
    tracker.timestamps.sort((a, b) => a - b);

    const count = tracker.timestamps.length;

    const shouldLog =
        count > config.log &&
        !tracker.logged;

    const shouldDelete =
        count > config.delete;

    const shouldWarn =
        count > config.warn &&
        (
            tracker.lastWarn === null ||
            now - tracker.lastWarn >= 30000
        );

    if (shouldLog) {
        tracker.logged = true;
    }

    if (shouldWarn) {
        tracker.lastWarn = now;
    }

    if (tracker.timestamps.length > config.warn + 1) {
        tracker.timestamps = tracker.timestamps.slice(
            -(config.warn + 1)
        );
    }

    return {
        count,
        log: shouldLog,
        delete: shouldDelete,
        warn: shouldWarn
    };
};

const cleanupSpam = function () {
    const now = Date.now();

    for (const key of Object.keys(trackers)) {
        if (now - trackers[key].lastSeen > 120000) {
            delete trackers[key];
        }
    }
};

setInterval(cleanupSpam, 60000).unref();

module.exports = {
    trackSpam,
    cleanupSpam
};