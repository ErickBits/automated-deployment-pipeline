#!/usr/bin/env bash
set -euo pipefail

CLUSTER="${ECS_CLUSTER:-url-shortener-cluster}"
SERVICE="${ECS_SERVICE:-url-shortener-service}"
REGION="${AWS_REGION:-us-east-1}"
IMAGE="${1:-}"

if [ -z "$IMAGE" ]; then
  echo "Usage: $0 <image-uri>"
  exit 1
fi

echo "Deploying $IMAGE to ECS service $SERVICE in cluster $CLUSTER"

TASK_DEF=$(aws ecs describe-task-definition \
  --task-definition "$SERVICE" \
  --region "$REGION" \
  --query 'taskDefinition' \
  --output json)

NEW_TASK_DEF=$(echo "$TASK_DEF" | jq \
  --arg IMAGE "$IMAGE" \
  '.containerDefinitions[0].image = $IMAGE |
   del(.taskDefinitionArn, .revision, .status, .requiresAttributes, .compatibilities, .registeredAt, .registeredBy)')

REGISTERED=$(aws ecs register-task-definition \
  --region "$REGION" \
  --cli-input-json "$NEW_TASK_DEF" \
  --query 'taskDefinition.taskDefinitionArn' \
  --output text)

echo "Registered new task definition: $REGISTERED"

aws ecs update-service \
  --cluster "$CLUSTER" \
  --service "$SERVICE" \
  --task-definition "$REGISTERED" \
  --region "$REGION" \
  --no-cli-pager

echo "Waiting for service to stabilize..."
aws ecs wait services-stable \
  --cluster "$CLUSTER" \
  --services "$SERVICE" \
  --region "$REGION"

echo "Deployment complete."
