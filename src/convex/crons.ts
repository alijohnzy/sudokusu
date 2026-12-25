import { cronJobs } from 'convex/server';
import { internal } from './_generated/api';

const crons = cronJobs();

crons.cron('start the day', '0 0 * * *', internal.daily.keepUp, {});
// This one also runs as soon as it is deployed, and again when the other one failed
crons.interval('keep up', { hours: 1 }, internal.daily.keepUp, {});
crons.cron('remove unused accounts', '30 0 * * *', internal.players.removeUnused, {});
crons.interval('keep up with Matches', { minutes: 5 }, internal.matches.keepUp, {});

export default crons;
