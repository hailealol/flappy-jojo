let config = {
    renderer: Phaser.AUTO,
    width: 950,
    height: 700,
    physics: {
        default: "arcade",
        arcade: {
            gravity: { y: 300},
            debug: false,
        },
    },
    scene: {
        preload: preload,
        create: create,
        update: update,
    },
};

let game = new Phaser.Game(config);

// load images, sprites, sounds, etc.
function preload() {
    this.load.image("background", "./assets/background.png");
    this.load.image("column", "./assets/column.png");
    this.load.image("seed", "./assets/seed.png");
    this.load.image("bird", "./assets/bird.png");
    this.load.audio("collect", "./assets/audio/collectSound.mp3");
    this.load.audio("failure", "./assets/audio/failureSound.mp3");
    this.load.audio("wings", "./assets/audio/wingsSound.mp3");
}

let bird;
let hasLanded = false;
let cursors;
let hasBumped;
let isGameStarted = false;
let isGameOver = false;
let messageToPlayer, displayScore;
let topColumns, bottomColumns, seeds;
let score = 0;
let highscore = 0;

// generates pair of columns by enforcing passage size, vertical variation, and boundary constraints to make sure no level is impossible
function generateColumns() {
    topColumns.clear(true, true);
    bottomColumns.clear(true, true);

    let totalColumns = Phaser.Math.Between(3, 4);

    // passage size limits relative to the bird's height
    let minGap = Math.ceil(bird.displayHeight * 1);
    let maxGap = Math.ceil(bird.displayHeight * 2.2);

    // initial horizontal position of the first pair and passage center
    let x = 250;
    let previousGapCenter = 350;

    // generate columns
    for (let i = 0; i < totalColumns; i++) {
        let gapSize = Phaser.Math.Between(minGap, maxGap);

        // limit the variation of vertical gap size to prevent drastic changes in future columns
        let gapCenter = Phaser.Math.Clamp(
            previousGapCenter + Phaser.Math.Between(-120, 120),
            200,
            500
        );

        // upper and lower boundaries of the passage
        let topEdge = gapCenter - gapSize / 2;
        let bottomEdge = gapCenter + gapSize / 2;

        let topColumn = topColumns.create(x, 0, "column");
        
        // subtract half the column height to align its bottom edge with the upper boundary of the passage
        topColumn
            .setScale(0.7)
            .setFlipY(true)
            .setY(Math.min(
                topEdge - topColumn.displayHeight / 2,
                topColumn.displayHeight / 2
            )) // prevent the column from floating below the ceiling
            .refreshBody();

        // add half the column height to align its top edge with the lower boundary of the passage =
        let bottomColumn = bottomColumns.create(x, 0, "column");
        bottomColumn
            .setScale(0.7)
            .setY(Math.max(
                bottomEdge + bottomColumn.displayHeight / 2,
                this.scale.height - bottomColumn.displayHeight / 2
            )) // prevent the column from floating above the floor
            .refreshBody();

        // reduce collision box sizes
        topColumn.body.setSize(
            topColumn.displayWidth * 0.7,
            topColumn.displayHeight * 0.8
        );

        bottomColumn.body.setSize(
            bottomColumn.displayWidth * 0.7,
            bottomColumn.displayHeight * 0.8
        );

        // store the current passage center for next column to reference
        previousGapCenter = gapCenter;

        // randomly space the columns horizontally
        x += Phaser.Math.Between(200, 300);

        // stop when next column goes off screen
        if (x > 900) {
            break;
        }
    }
}

function generateSeeds() {
    seeds.clear(true, true);

    seeds.createMultiple({
        key: "seed",
        repeat: 1
    });

    seeds.children.iterate((seed) => {
        seed.setScale(0.3).setDepth(2);

        do {
            let x = Math.floor(Math.random() * 900);
            let y = Math.floor(Math.random() * 650);

            seed.setPosition(x, y);
        } while (seedColumnOverlap(seed));

        seed.refreshBody();
    });
}

// check whether a seed's position is valid by not overlapping with columns
// makes sure seeds are spaced apared
function seedColumnOverlap(seed) {
    let seedBounds = seed.getBounds();
    let minDistance = 200;

    let columns = [
        ...topColumns.getChildren(),
        ...bottomColumns.getChildren()
    ];

    let columnOverlap = columns.some((column) => {
        return Phaser.Geom.Intersects.RectangleToRectangle(
            seedBounds,
            column.getBounds()
        );
    });

    let seedOverlap = seeds.getChildren().some((otherSeed => {
        if (seed === otherSeed) {
            return false;
        }

        let distance = Phaser.Math.Distance.Between(
            seed.x,
            seed.y,
            otherSeed.x,
            otherSeed.y
        );

        // reject placements that are too close together or are overlapping
        return distance < minDistance || Phaser.Geom.Intersects.RectangleToRectangle(seedBounds, otherSeed.getBounds());
    }));

    // position is invalid if either constraint is violated
    return columnOverlap || seedOverlap;
}

function collectSeed(bird, seed) {
    seed.destroy();
    this.sound.play("collect", {volume: 0.6});
    score++;
    displayScore.text = `Score: ${score}\nHighscore: ${highscore}`
}

// set up the game world, characters, physics, and controls
function create() {
    isGameStarted = false;
    isGameOver = false;
    hasLanded = false;
    hasBumped = false;
    score = 0;

    const background = this.add.image(0, 0, "background").setOrigin(0, 0).setDisplaySize(this.scale.width, this.scale.height);


    bird = this.physics.add.sprite(15, 15, 'bird').setScale(.4).setDepth(3);
    bird.body.setSize(
        bird.width * 0.6,
        bird.height * 0.6
    );
    bird.setBounce(0.2);
    bird.setCollideWorldBounds(true);
    bird.body.setAllowGravity(false);

    cursors = this.input.keyboard.createCursorKeys();

    topColumns = this.physics.add.staticGroup();
    bottomColumns = this.physics.add.staticGroup();
    seeds = this.physics.add.staticGroup();

    generateColumns.call(this);
    generateSeeds.call(this);

    this.physics.add.overlap(
        bird,
        seeds,
        collectSeed,
        null,
        this
    );
    this.physics.add.overlap(
        bird,
        topColumns,
        () => (hasBumped = true),
        null,
        this
    );
    this.physics.add.overlap(
        bird,
        bottomColumns,
        () => (hasBumped = true),
        null,
        this
    );

    this.physics.add.collider(bird, topColumns);
    this.physics.add.collider(bird, bottomColumns);
    
    messageToPlayer = this.add.text(
        this.scale.width / 2,
        this.scale.height / 2,
        `Instructions:\n01. Press the [space bar] to start\n02. Fly using the up arrow\n03. Collect as many seeds as you can while avoiding the vegetables`,
        {
            fontFamily: '"Times New Roman", Times, "Liberation Serif", Georgia, serif',
            fontSize: "25px",
            color: "white",
            backgroundColor: "black",
            align: "left",
            padding: { x: 12, y: 10 },
            wordWrap: { width: this.scale.width - 40 },
        }
    ).setOrigin(0.5, 0.7).setDepth(5);

    displayScore = this.add.text(
        this.scale.width / 2,
        15,
        `Score: ${score}\nHightscore: ${highscore}`,
        {
            fontFamily: '"Times New Roman", Times, "Liberation Serif", Georgia, serif',
            fontSize: "25px",
            color: "white",
            backgroundColor: "black",
            align: "left",
            padding: { x: 12, y: 8 },
            wordWrap: { width: this.scale.width - 40 },
        }
    ).setOrigin(0.5, 0).setDepth(5);
}

// update movement and handle gameplay
function update() {
    if (Phaser.Input.Keyboard.JustDown(cursors.space)) {
        if (isGameOver) {
            this.scene.restart();
            return;
        } else if (!isGameStarted) {
            isGameStarted = true;
            bird.body.setAllowGravity(true);
            messageToPlayer.setVisible(false);
        }
    }

    if (isGameStarted && Phaser.Input.Keyboard.JustDown(cursors.up)) {
        this.sound.play("wings", {volume: 0.8});
    } 

    if (isGameOver) {
        return;
    }

    if (bird.body.blocked.down) {
        hasLanded = true;
    }

    if (hasLanded || hasBumped) {
        isGameOver = true;
        isGameStarted = false;
        messageToPlayer.setVisible(true); 
        messageToPlayer.text = `You crashed!\nPress the [space bar] to try again.`;
        this.sound.play("failure", {volume: 0.6});
        bird.setVelocity(0, 0);
        this.physics.pause();
        if (score > highscore) {
            highscore = score;
        }
        return;
    } 
 
    if (!isGameStarted) {
        return;
    }

    bird.body.velocity.x = 75;

    if (cursors.up.isDown) {
        bird.setVelocityY(-160);
    }

    if (bird.body.blocked.right) {
        bird.setPosition(64, bird.y);
        generateColumns.call(this);
        generateSeeds.call(this);
        return;
    } 
}