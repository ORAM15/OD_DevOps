package com.oram.clashingdevtools.data

/** One learnable chapter, mirroring the web game's chapter list. */
data class Chapter(
    val id: String,
    val title: String,
    val topic: String,
    val summary: String,
    val objectives: String,
    val isPreview: Boolean = false
)

/** One daily mission, mirroring the web game's DAILY_MISSIONS. */
data class Mission(
    val id: String,
    val title: String,
    val progress: Int,
    val target: Int,
    val claimed: Boolean
)

/** Player totals stored in the `player_progress` table. */
data class PlayerProgress(
    val buildPower: Int,
    val gold: Int,
    val elixir: Int,
    val data: Int,
    val xp: Int
)

/** The four chapters shown in the Learn tab. */
val CHAPTERS = listOf(
    Chapter(
        id = "git",
        title = "Git Fundamentals",
        topic = "Version control",
        summary = "Learn how a village repo is born: init, add, commit and branch. " +
            "Every building in the village is a commit in your history.",
        objectives = "• Create a repo and make your first commit\n" +
            "• Branch for a feature, then merge it back\n" +
            "• Read a log and find when a building was added"
    ),
    Chapter(
        id = "cicd",
        title = "CI/CD Pipeline",
        topic = "Automation",
        summary = "Turn commits into deploys: a Jenkins-style pipeline that lints, " +
            "tests and ships your village on every push — safely, or not at all.",
        objectives = "• Describe the lint → test → build stages\n" +
            "• Fix a failing pipeline run from its log\n" +
            "• Explain why a deploy is blocked, not broken"
    ),
    Chapter(
        id = "docker",
        title = "Docker & Containers",
        topic = "Packaging",
        summary = "Package the village as an image, run it as a container, and keep " +
            "dev and production identical. Same image, every machine.",
        objectives = "• Build an image from a Dockerfile\n" +
            "• Start, stop and inspect a container\n" +
            "• Explain image vs container in one sentence"
    ),
    Chapter(
        id = "cloud",
        title = "Cloud & Deployment",
        topic = "Going live",
        summary = "Preview only: where the village goes when it leaves your machine. " +
            "This chapter is a guided tour, not a deploy — the live deploy " +
            "stays a web-side step.",
        objectives = "• Name the pieces of a production deploy\n" +
            "• Read a deployment checklist\n" +
            "• Know what 'preview' means here",
        isPreview = true
    )
)

/** The eight daily missions, with the same targets as the web game. */
val DAILY_MISSIONS = listOf(
    Mission("daily-collect-gold", "Collect 300 gold", 0, 300, false),
    Mission("daily-collect-elixir", "Collect 200 elixir", 0, 200, false),
    Mission("daily-harvest", "Harvest 3 crops", 0, 3, false),
    Mission("daily-build", "Start 1 building upgrade", 0, 1, false),
    Mission("daily-quiz", "Answer 3 quiz questions", 0, 3, false),
    Mission("daily-farm", "Send 2 farm orders", 0, 2, false),
    Mission("daily-scout", "Complete 1 scout expedition", 0, 1, false),
    Mission("daily-visit", "Open the village 2 times", 0, 2, false)
)
