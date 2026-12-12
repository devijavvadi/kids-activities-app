pipeline {
    agent any

    environment {
        AWS_REGION     = 'us-east-2'
        AWS_ACCOUNT_ID = '549034770850'
        ECR_REGISTRY   = "${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"
    }

    stages {
        stage('Checkout Code') {
            steps {
                checkout scm
            }
        }

        stage('SonarQube Code Analysis') {
            steps {
                withSonarQubeEnv('SonarQube') {
                    sh '''
                       docker run --rm \
                          -e SONAR_HOST_URL="${SONAR_HOST_URL}" \
                          -e SONAR_TOKEN="${SONAR_AUTH_TOKEN}" \
                          -v "${WORKSPACE}:/usr/src" \
                          sonarsource/sonar-scanner-cli \
                          -Dsonar.projectKey=kids-activities-app \
                          -Dsonar.projectName=kids-activities-app \
                          -Dsonar.sources=frontend,gateway,services/chess,services/guitar \
                          -Dsonar.exclusions=**/node_modules/**,**/*.test.js
                    '''
                }
            }
        }

        stage('Login to Amazon ECR') {
            steps {
                sh '''
                    aws ecr get-login-password --region ${AWS_REGION} | \
                    docker login --username AWS --password-stdin ${ECR_REGISTRY}
                '''
            }
        }

        stage('Build & Push Docker Images') {
            steps {
                script {
                    def services = [
                        'kids-activity-frontend'   : 'frontend',
                        'kids-activity-api-gateway': 'gateway',
                        'kids-activity-chess'      : 'services/chess',
                        'kids-activity-guitar'     : 'services/guitar'
                    ]

                    services.each { repoName, folderPath ->
                        echo "=== *************Building and pushing ${repoName} from ./${folderPath} ===*********"
                        sh """
                            docker build -t ${ECR_REGISTRY}/${repoName}:${BUILD_NUMBER} -t ${ECR_REGISTRY}/${repoName}:latest ./${folderPath}
                            docker push ${ECR_REGISTRY}/${repoName}:${BUILD_NUMBER}
                            docker push ${ECR_REGISTRY}/${repoName}:latest
                        """
                    }
                }
            }
        }
    }

    post {
        always {
            sh 'docker image prune -f'
        }
    }
}
