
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
                    // Map: "ECR-Repository-Name" : "Folder-Path-In-Repo"
                    def services = [
                        'kids-activity-frontend'   : 'frontend',
                        'kids-activity-api-gateway': 'api-gateway',
                        'kids-activity-chess'      : 'chess',
                        'kids-activity-guitar'     : 'guitar'
                    ]

                    services.each { repoName, folderPath ->
                        echo "=== Building and pushing ${repoName} from ./${folderPath} ===="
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
