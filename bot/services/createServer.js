const AWS = require("aws-sdk");
const { getLatestTaskDefinition } = require("./ecs");
const { getSSMParameterValue } = require("./ssm");
require("dotenv").config();

const ecsClient = new AWS.ECS({
  region: process.env.AWS_REGION,
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY_ID,
});

const ec2Client = new AWS.EC2({
  region: process.env.AWS_REGION,
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY_ID,
});

/**
 * Lance une tâche ECS Fargate et retourne l'IP publique et l'ARN.
 */
const runECSTask = async (taskDefinition, containersEnvironment) => {
  const subnetId = await getSSMParameterValue("/minecraft-server/subnet_id");
  const securityGroupId = await getSSMParameterValue("/minecraft-server/securitygroup_id");
  const { revision } = await getLatestTaskDefinition(taskDefinition);

  console.log(`➡️ Preparing to run ECS Task with definition: ${taskDefinition}:${revision}`);
  console.log("➡️ Using subnet:", subnetId, "and security group:", securityGroupId);

  const runTaskParams = {
    cluster: process.env.AWS_ECS_CLUSTER_NAME,
    taskDefinition: `${taskDefinition}:${revision}`,
    launchType: "FARGATE",
    overrides: {
      containerOverrides: [
        {
          name: taskDefinition,
          environment: containersEnvironment,
          cpu: 4096,
          memory: 8192,
        },
      ],
    },
    networkConfiguration: {
      awsvpcConfiguration: {
        subnets: [subnetId],
        securityGroups: [securityGroupId],
        assignPublicIp: "ENABLED",
      },
    },
    count: 1,
  };

  try {
    const { tasks } = await ecsClient.runTask(runTaskParams).promise();
    const taskArn = tasks?.[0]?.taskArn;
    if (!taskArn) throw new Error("No task ARN returned from ECS");
    console.log("✅ ECS task launched with ARN:", taskArn);

    await ecsClient.waitFor("tasksRunning", {
      cluster: process.env.AWS_ECS_CLUSTER_NAME,
      tasks: [taskArn],
    }).promise();

    let publicIp = null;
    let privateIp = null;
    let attempts = 0;

    while (!publicIp && attempts < 10) {
      const { tasks: describedTasks } = await ecsClient.describeTasks({
        cluster: process.env.AWS_ECS_CLUSTER_NAME,
        tasks: [taskArn],
      }).promise();

      const networkInterface = describedTasks?.[0]?.containers?.[0]?.networkInterfaces?.[0];
      privateIp = networkInterface?.privateIpv4Address;

      if (privateIp) {
        console.log("🔍 Found private IP:", privateIp);

        const { NetworkInterfaces } = await ec2Client.describeNetworkInterfaces({
          Filters: [{ Name: "private-ip-address", Values: [privateIp] }],
        }).promise();

        publicIp = NetworkInterfaces?.[0]?.Association?.PublicIp;
        if (publicIp) {
          console.log("✅ Found public IP:", publicIp);
          break;
        }
      }

      attempts++;
      console.log(`⏳ Retry ${attempts}/10...`);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    if (!publicIp) throw new Error("Public IP not found after retries");

    return {
      publicIpAddress: publicIp,
      taskArn,
    };
  } catch (err) {
    console.error("🔥 Error starting ECS task:", err);
    throw err;
  }
};

module.exports = { runECSTask };
