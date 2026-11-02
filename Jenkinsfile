pipeline {
    agent any

    options {
        timeout(time: 20, unit: 'MINUTES')
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Prepare Node') {
            steps {
                sh 'node --version'
                sh 'npm --version'
            }
        }

        stage('Install Dependencies') {
            steps {
                sh 'npm ci'
            }
        }

        stage('Dependency Audit') {
            steps {
                sh 'npm audit --audit-level=low'
            }
        }

        stage('Type Check') {
            steps {
                sh 'npm run lint'
            }
        }

        stage('Tests') {
            steps {
                sh 'npm test'
            }
        }

        stage('Firestore Rules') {
            when {
                expression {
                    sh(script: 'command -v java >/dev/null 2>&1', returnStatus: true) == 0
                }
            }
            steps {
                sh 'npx --yes firebase-tools@15.34.2 emulators:exec --config firebase.json --project demo-clashing-devtools --only firestore "npm run test:firestore"'
            }
        }

        stage('Production Build') {
            steps {
                sh 'npm run build'
            }
        }

        stage('Container Image') {
            when {
                expression {
                    sh(script: 'command -v docker >/dev/null 2>&1', returnStatus: true) == 0
                }
            }
            steps {
                sh 'docker build -t clashing-devtools-3d:${BUILD_NUMBER} .'
            }
        }

        stage('Staging Health Check') {
            when {
                expression {
                    return env.STAGING_HEALTH_URL?.trim()
                }
            }
            steps {
                sh 'curl --fail --silent --show-error "${STAGING_HEALTH_URL%/}/healthz"'
            }
        }
    }

    post {
        success {
            echo 'Source validation completed successfully.'
        }
        failure {
            echo 'Source validation failed. Review the stage output for the first failing check.'
        }
    }
}
