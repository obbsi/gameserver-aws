const aws = require("aws-sdk");
const { getLocalDatabase } = require("../services/serverDatabase");
const { killServer } = require("../services/killServer");
require("dotenv").config();

const ecsClient = new aws.ECS({
  region: process.env.AWS_REGION,
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY_ID,
  },
});

/**
 * Watch ECS tasks and clean up if a server is stopped manually (/stop in-game)
 */
const watchStoppedServers = () => {
  setInterval(async () => {
    const db = getLocalDatabase();
    const taskArns = Object.keys(db);

    if (taskArns.length === 0) return;

    try {
      const { tasks } = await ecsClient.describeTasks({
        cluster: process.env.AWS_ECS_CLUSTER_NAME,
        tasks: taskArns,
      }).promise();

      const stoppedTasks = tasks.filter(task => task.lastStatus === "STOPPED");

      for (const task of stoppedTasks) {
        const taskArn = task.taskArn;
        const taskInfo = db[taskArn];
        if (!taskInfo) continue;

        // Utiliser killServer() pour nettoyage + logs cohérents
        await killServer(taskArn);
      }
    } catch (err) {
      console.error("Erreur lors de la vérification des tâches ECS:", err);
    }
  }, 15000); // Check every 15s
};

module.exports = { watchStoppedServers };
