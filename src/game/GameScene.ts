import Phaser from 'phaser';
import witchImage from '../assets/witch.svg';
import { GAME_SETTINGS } from './settings';

export class GameScene extends Phaser.Scene {
  private player!: Phaser.GameObjects.Image;
  private ingredients: Phaser.GameObjects.Arc[] = [];
  private cauldron!: Phaser.GameObjects.Arc;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd!: Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
  private pauseKeys!: Phaser.Input.Keyboard.Key[];
  private pauseButton!: Phaser.GameObjects.Container;
  private pauseOverlay: Phaser.GameObjects.Container | null = null;
  private startOverlay!: Phaser.GameObjects.Container;
  private phaseText!: Phaser.GameObjects.Text;
  private phaseTimerText!: Phaser.GameObjects.Text;
  private phaseDetailsText!: Phaser.GameObjects.Text;
  private progressText!: Phaser.GameObjects.Text;
  private heatText!: Phaser.GameObjects.Text;
  private heatBar!: Phaser.GameObjects.Rectangle;
  private resultText!: Phaser.GameObjects.Text;
  private resultDetailsText!: Phaser.GameObjects.Text;
  private heatWarningTween: Phaser.Tweens.Tween | null = null;
  private lowHeatWarning = false;
  private heat: number = GAME_SETTINGS.heatMax;
  private collected = 0;
  private phaseTwo = false;
  private hazards: Phaser.GameObjects.Arc[] = [];
  private hitCooldown = 0;
  private destination: { x: number; y: number } | null = null;
  private marker!: Phaser.GameObjects.Arc;
  private spawned = 0;
  private elapsed = 0;
  private spawnElapsed = 0;
  private phaseThree = false;
  private paused = false;
  private started = false;
  private gameOver = false;

  constructor() {
    super('GameScene');
  }

  preload(): void {
    this.load.image('witch', witchImage);
  }

  create(): void {
    const { width, height } = this.scale;
    this.heat = GAME_SETTINGS.heatMax;
    this.collected = 0;
    this.phaseTwo = false;
    this.phaseThree = false;
    this.hazards = [];
    this.destination = null;
    this.spawned = 0;
    this.hitCooldown = 0;
    this.elapsed = 0;
    this.spawnElapsed = 0;
    this.pauseOverlay = null;
    this.paused = false;
    this.started = false;
    this.gameOver = false;
    this.lowHeatWarning = false;
    this.heatWarningTween = null;
    this.ingredients = [];

    this.drawClearing(width, height);

    const aim = (pointer: Phaser.Input.Pointer) => {
      if (!this.started || this.paused || this.gameOver || pointer.y < 115 || pointer.y > height - 210) return;
      const x = Phaser.Math.Clamp(pointer.x, 32, width - 32);
      const y = Phaser.Math.Clamp(pointer.y, 146, height - 246);
      this.destination = { x, y };
      this.marker.setPosition(x, y).setVisible(true);
    };
    this.marker = this.add.circle(0, 0, 10).setStrokeStyle(2, 0xfbe0a4).setVisible(false);
    const drag = (pointer: Phaser.Input.Pointer) => {
      if (pointer.isDown && this.destination) aim(pointer);
    };
    this.input.on('pointerdown', aim);
    this.input.on('pointermove', drag);
    const pause = () => this.togglePause();
    const mobilePause = document.getElementById('touch-pause');
    mobilePause?.addEventListener('click', pause);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerdown', aim);
      this.input.off('pointermove', drag);
      mobilePause?.removeEventListener('click', pause);
    });

    this.pauseButton = this.add
      .container(80, 46)
      .setDepth(1)
      .setSize(112, 40)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.togglePause());
    this.pauseButton.add([
      this.add.rectangle(0, 0, 112, 40, 0x3c315d).setStrokeStyle(1, 0xbd9ada).setOrigin(0.5),
      this.add.text(0, 0, 'ПАУЗА', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '16px',
        color: '#ffffff',
      }).setOrigin(0.5),
    ]);

    this.add
      .text(width / 2, 20, 'Ведьма и остывающий котёл', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '26px',
        color: '#ffffff',
      })
      .setOrigin(0.5, 0);

    this.add
      .text(width / 2, 58, 'Стрелки, WASD или касание поля · P / Esc — пауза', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '17px',
        color: '#cbd5e1',
      })
      .setOrigin(0.5, 0);

    this.add.circle(width - 90, 170, 67, 0xae77ff, 0.13).setStrokeStyle(2, 0xae77ff, 0.5);
    this.add.ellipse(width - 90, 187, 69, 35, 0x0b0917);
    this.cauldron = this.add.circle(width - 90, 170, 31, 0x7347aa).setStrokeStyle(4, 0xe7beff);
    this.add.ellipse(width - 90, 157, 48, 14, 0xe8a9ff, 0.85);
    this.add
      .text(width - 90, 170, 'КОТЁЛ', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '12px',
        color: '#ffffff',
      })
      .setOrigin(0.5);

    this.player = this.add.image(70, 150, 'witch').setDisplaySize(64, 72).setDepth(2);
    for (let i = 0; i < GAME_SETTINGS.ingredientsOnField; i += 1) {
      this.spawnIngredient();
    }
    this.phaseText = this.add.text(24, height - 188, '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '18px',
      color: '#ffffff',
    });
    this.phaseTimerText = this.add.text(24, height - 164, '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '16px',
      color: '#cbd5e1',
    });
    this.phaseDetailsText = this.add.text(24, height - 140, '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '15px',
      color: '#cbd5e1',
    });
    this.progressText = this.add.text(24, height - 112, '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '20px',
      color: '#ffffff',
    });
    this.heatText = this.add.text(24, height - 76, '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '18px',
      color: '#ffffff',
    });
    this.heatBar = this.add
      .rectangle(24, height - 42, GAME_SETTINGS.heatBarWidth, 16, 0xf97316)
      .setOrigin(0, 0.5);
    this.resultText = this.add.text(width / 2, height / 2, '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '38px',
      color: '#ffffff',
      align: 'center',
    }).setOrigin(0.5);
    this.resultDetailsText = this.add.text(width / 2, height / 2 + 50, '', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '20px',
      color: '#e2e8f0',
      align: 'center',
    }).setOrigin(0.5);

    this.updateHud();
    this.showStartScreen();

    if (!this.input.keyboard) {
      throw new Error('Keyboard input is unavailable.');
    }

    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    }) as Record<'up' | 'down' | 'left' | 'right', Phaser.Input.Keyboard.Key>;
    this.pauseKeys = [
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.P),
      this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC),
    ];
  }

  update(_time: number, delta: number): void {
    if (this.gameOver || !this.started) return;

    if (this.pauseKeys.some((key) => Phaser.Input.Keyboard.JustDown(key))) {
      this.togglePause();
    }
    if (this.paused) return;

    const seconds = Math.min(delta, 100) / 1000;
    this.elapsed += seconds;
    this.spawnElapsed += seconds;
    this.hitCooldown = Math.max(0, this.hitCooldown - seconds);
    this.hazards.forEach((hazard, index) => {
      hazard.x = 230 + index * 220 + Math.sin(this.elapsed * (this.phaseThree ? 1.15 : 0.7) + index * 2) * 90;
      hazard.y = 255 + Math.cos(this.elapsed * 0.9 + index * 2) * 65;
      if (this.hitCooldown === 0 && Phaser.Math.Distance.Between(this.player.x, this.player.y, hazard.x, hazard.y) < 40) {
        this.heat = Math.max(0, this.heat - (this.phaseThree ? GAME_SETTINGS.finalHazardHeatLoss : GAME_SETTINGS.hazardHeatLoss));
        this.hitCooldown = GAME_SETTINGS.hitCooldownSeconds;
        this.player.setTint(0xff7777);
        this.tweens.add({ targets: this.player, alpha: 0.45, duration: 150, yoyo: true, repeat: 2,
          onComplete: () => { this.player.clearTint(); this.player.setAlpha(1); } });
      }
    });

    let dx = 0;
    let dy = 0;

    if (this.cursors.left.isDown || this.wasd.left.isDown) dx -= 1;
    if (this.cursors.right.isDown || this.wasd.right.isDown) dx += 1;
    if (this.cursors.up.isDown || this.wasd.up.isDown) dy -= 1;
    if (this.cursors.down.isDown || this.wasd.down.isDown) dy += 1;

    const keyboardMove = dx !== 0 || dy !== 0;
    if (keyboardMove) {
      this.destination = null;
      this.marker.setVisible(false);
    } else if (this.destination) {
      dx = this.destination.x - this.player.x;
      dy = this.destination.y - this.player.y;
    }

    if (dx !== 0 || dy !== 0) {
      const length = Math.hypot(dx, dy);
      const speed = this.phaseThree
        ? GAME_SETTINGS.phaseThreePlayerSpeed
        : this.phaseTwo
        ? GAME_SETTINGS.phaseTwoPlayerSpeed
        : GAME_SETTINGS.playerSpeed;
      const step = keyboardMove ? speed * seconds : Math.min(length, speed * seconds);
      this.player.x += (dx / length) * step;
      this.player.y += (dy / length) * step;
      if (this.destination && step >= length) {
        this.destination = null;
        this.marker.setVisible(false);
      }
    }

    this.keepPlayerOnScreen();
    const heatDrain = this.phaseThree
      ? GAME_SETTINGS.phaseThreeHeatDrainPerSecond
      : this.phaseTwo
      ? GAME_SETTINGS.phaseTwoHeatDrainPerSecond
      : GAME_SETTINGS.phaseOneHeatDrainPerSecond;
    const heatLoss = heatDrain * seconds;
    this.heat = Math.max(0, this.heat - heatLoss);
    if (Phaser.Math.Distance.Between(this.player.x, this.player.y, this.cauldron.x, this.cauldron.y) < 70) {
      this.heat = Math.min(GAME_SETTINGS.heatMax, this.heat + GAME_SETTINGS.reheatPerSecond * seconds);
    }
    this.checkIngredient();
    this.updateHud();

    if (this.heat <= 0) {
      this.endGame(false);
    } else if (this.collected >= GAME_SETTINGS.ingredientsNeeded &&
      Phaser.Math.Distance.Between(this.player.x, this.player.y, this.cauldron.x, this.cauldron.y) < 70) {
      this.endGame(true);
    }
  }

  private togglePause(): void {
    if (this.gameOver || !this.started) return;

    this.paused = !this.paused;
    this.destination = null;
    this.marker.setVisible(false);
    if (this.paused) this.tweens.pauseAll();
    else this.tweens.resumeAll();
    if (this.paused) {
      const overlay = this.add.container(this.scale.width / 2, this.scale.height / 2).setDepth(10);
      overlay.add([
        this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x020617, 0.75),
        this.add.text(0, -42, 'Пауза', {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '36px',
          color: '#ffffff',
        }).setOrigin(0.5),
      ]);

      const resumeButton = this.add
        .container(0, 32)
        .setSize(220, 56)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.togglePause());
      resumeButton.add([
        this.add.rectangle(0, 0, 220, 56, 0x7c3aed),
        this.add.text(0, 0, 'Продолжить', {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '18px',
          wordWrap: { width: 820 },
          color: '#ffffff',
        }).setOrigin(0.5),
      ]);
      overlay.add(resumeButton);
      this.pauseOverlay = overlay;
      return;
    }

    this.pauseOverlay?.destroy(true);
    this.pauseOverlay = null;
  }

  private showPhaseTwoAnnouncement(): void {
    const announcement = this.add
      .container(this.scale.width / 2, this.scale.height / 2)
      .setDepth(5)
      .setAlpha(0)
      .setScale(0.7);
    announcement.add([
      this.add.text(0, -12, this.phaseThree ? 'ФАЗА 3' : 'ФАЗА 2', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '48px',
        color: '#fbbf24',
        stroke: '#3b0764',
        strokeThickness: 8,
        fontStyle: 'bold',
      }).setOrigin(0.5),
      this.add.text(0, 34, this.phaseThree ? 'Три сгустка быстрее и опаснее. Вернитесь к котлу!' : 'Огненный сгусток забирает тепло — обходите его', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '22px',
        color: '#ffffff',
        stroke: '#3b0764',
        strokeThickness: 5,
      }).setOrigin(0.5),
    ]);

    this.tweens.add({
      targets: announcement,
      alpha: 1,
      scale: 1,
      duration: 350,
      yoyo: true,
      hold: 1400,
      onComplete: () => announcement.destroy(),
    });
  }

  private keepPlayerOnScreen(): void {
    const halfWidth = this.player.displayWidth / 2;
    const halfHeight = this.player.displayHeight / 2;
    this.player.x = Phaser.Math.Clamp(this.player.x, halfWidth, this.scale.width - halfWidth);
    this.player.y = Phaser.Math.Clamp(
      this.player.y,
      110 + halfHeight,
      this.scale.height - 210 - halfHeight,
    );
  }

  private checkIngredient(): void {
    for (let i = this.ingredients.length - 1; i >= 0; i -= 1) {
      const ingredient = this.ingredients[i];
      const distance = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        ingredient.x,
        ingredient.y,
      );

      if (distance > 36) continue;

      const x = ingredient.x;
      const y = ingredient.y;
      const ember = ingredient.getData('ember') === true;
      ingredient.destroy();
      if (ember) this.heat = Math.min(GAME_SETTINGS.heatMax, this.heat + GAME_SETTINGS.emberHeat);
      const ring = this.add.circle(x, y, 18).setStrokeStyle(3, 0xbbf7d0);
      const label = this.add.text(x, y - 25, ember ? '+1 · тепло' : '+1', { fontSize: '24px', color: '#bbf7d0' }).setOrigin(0.5);
      this.tweens.add({ targets: ring, scale: 2, alpha: 0, duration: 450, onComplete: () => ring.destroy() });
      this.tweens.add({ targets: label, y: y - 65, alpha: 0, duration: 650, onComplete: () => label.destroy() });
      this.ingredients.splice(i, 1);
      this.collected += 1;

      if (
        !this.phaseTwo &&
        this.collected >= GAME_SETTINGS.phaseTwoProgressThreshold
      ) {
        this.phaseTwo = true;
        this.addHazard();
        this.showPhaseTwoAnnouncement();
      }

      if (!this.phaseThree && this.collected >= GAME_SETTINGS.phaseThreeProgressThreshold) {
        this.phaseThree = true;
        this.addHazard();
        this.addHazard();
        this.showPhaseTwoAnnouncement();
      }
    }

    if (this.collected + this.ingredients.length < GAME_SETTINGS.ingredientsNeeded &&
      this.spawnElapsed >= GAME_SETTINGS.spawnIntervalSeconds && this.ingredients.length < GAME_SETTINGS.ingredientsOnField) {
      this.spawnElapsed = 0;
      this.spawnIngredient();
    }

  }

  private drawClearing(width: number, height: number): void {
    const art = this.add.graphics();
    art.fillGradientStyle(0x171329, 0x221735, 0x102923, 0x211c37);
    art.fillRect(0, 0, width, height);
    art.fillStyle(0x326052, 0.24);
    art.fillEllipse(width / 2, 263, width - 62, 348);
    art.lineStyle(2, 0x9bdbb7, 0.22);
    art.strokeEllipse(width / 2, 263, width - 62, 348);
    for (let index = 0; index < 64; index += 1) {
      const x = 25 + (index * 197) % (width - 50);
      const y = 124 + (index * 37) % 293;
      art.fillStyle(index % 3 === 0 ? 0xe5ca80 : 0x86b990, 0.32);
      art.fillCircle(x, y, 1 + index % 3);
    }
    art.fillStyle(0x151124, 0.94);
    art.fillRoundedRect(14, height - 207, width - 28, 194, 18);
    art.lineStyle(2, 0xb491cf, 0.5);
    art.strokeRoundedRect(14, height - 207, width - 28, 194, 18);
  }

  private addHazard(): void {
    const hazard = this.add.circle(470, 255, 22, 0xc2410c).setStrokeStyle(3, 0xfed7aa);
    this.hazards.push(hazard);
  }

  private spawnIngredient(): void {
    const margin = 80;
    this.spawned += 1;
    const ember = this.spawned % 9 === 0;
    const ingredient = this.add.circle(
      Phaser.Math.Between(margin, this.scale.width - margin),
      Phaser.Math.Between(150, this.scale.height - 250),
      15,
      ember ? 0xf3b84b : 0x54d6a2,
    ).setStrokeStyle(3, ember ? 0xffedb5 : 0xc3ffda).setData('ember', ember);
    this.ingredients.push(ingredient);
  }

  private updateHud(): void {
    this.phaseText.setText(
      this.phaseThree ? GAME_SETTINGS.phaseThreeName : this.phaseTwo ? GAME_SETTINGS.phaseTwoName : GAME_SETTINGS.phaseOneName,
    );
    this.phaseText.setColor(this.phaseTwo ? '#fbbf24' : '#ffffff');
    this.phaseTimerText.setText(
      this.phaseThree
        ? (this.collected >= GAME_SETTINGS.ingredientsNeeded ? 'Вернитесь к котлу, чтобы завершить зелье' : 'Финальный сбор · три огненных сгустка')
        : this.phaseTwo
        ? `До фазы 3: ${this.collected} / ${GAME_SETTINGS.phaseThreeProgressThreshold}`
        : `До фазы 2: ${this.collected} / ${GAME_SETTINGS.phaseTwoProgressThreshold} ингредиентов`,
    );
    this.phaseDetailsText.setText(
      `Время: ${Math.floor(this.elapsed / 60)}:${String(Math.floor(this.elapsed % 60)).padStart(2, '0')} · У котла восстанавливается тепло`,
    );
    this.progressText.setText(
      `★ Ингредиенты: ${this.collected} / ${GAME_SETTINGS.ingredientsNeeded}`,
    );
    this.heatText.setText(`♨ Тепло котла: ${Math.ceil(this.heat)}%`);
    this.heatBar.width = GAME_SETTINGS.heatBarWidth * (this.heat / GAME_SETTINGS.heatMax);
    this.heatBar.fillColor = this.heat < 30 ? 0xef4444 : 0xf97316;

    const shouldWarn = this.heat <= 30;
    if (shouldWarn && !this.lowHeatWarning) {
      this.lowHeatWarning = true;
      this.heatWarningTween = this.tweens.add({
        targets: this.heatBar,
        alpha: 0.45,
        duration: 350,
        yoyo: true,
        repeat: -1,
      });
    } else if (!shouldWarn && this.lowHeatWarning) {
      this.heatWarningTween?.stop();
      this.heatWarningTween = null;
      this.heatBar.setAlpha(1);
      this.lowHeatWarning = false;
    }
  }

  private showStartScreen(): void {
    const { width, height } = this.scale;
    this.startOverlay = this.add.container(0, 0).setDepth(20);
    this.startOverlay.add(
      this.add.rectangle(width / 2, height / 2, width, height, 0x020617, 0.88)
        .setInteractive(),
    );
    this.startOverlay.add([
      this.add.text(width / 2, height / 2 - 112, 'Ведьма и остывающий котёл', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '36px',
        color: '#ffffff',
        fontStyle: 'bold',
        align: 'center',
      }).setOrigin(0.5),
      this.add.text(
        width / 2,
        height / 2 - 42,
        `Цель: соберите ${GAME_SETTINGS.ingredientsNeeded} ингредиентов, пока котёл не остыл.\nКоснитесь поля или используйте стрелки / WASD.\nЗолотые травы и котёл дают тепло. Собрав всё, вернитесь к котлу.`,
        {
          fontFamily: 'system-ui, sans-serif',
          fontSize: '18px',
          wordWrap: { width: 820 },
          color: '#e2e8f0',
          align: 'center',
          lineSpacing: 8,
        },
      ).setOrigin(0.5),
    ]);

    const button = this.add
      .container(width / 2, height / 2 + 68)
      .setSize(280, 76)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.started = true;
        this.tweens.resumeAll();
        this.startOverlay.destroy(true);
      });
    const buttonBackground = this.add.rectangle(0, 0, 280, 76, 0x16a34a)
      .setStrokeStyle(3, 0xbbf7d0);
    button.add([
      buttonBackground,
      this.add.text(0, 0, 'НАЧАТЬ ИГРУ', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '26px',
        color: '#ffffff',
        fontStyle: 'bold',
      }).setOrigin(0.5),
    ]);
    button.on('pointerover', () => buttonBackground.setFillStyle(0x15803d));
    button.on('pointerout', () => buttonBackground.setFillStyle(0x16a34a));
    this.startOverlay.add(button);
  }

  private endGame(won: boolean): void {
    if (this.gameOver) return;
    this.gameOver = true;
    this.tweens.getTweens().forEach((tween) => tween.complete());
    this.player.clearTint().setAlpha(1);
    this.heatWarningTween?.stop();
    this.heatWarningTween = null;
    this.heatBar.setAlpha(1);
    this.add.rectangle(this.scale.width / 2, this.scale.height / 2, this.scale.width, this.scale.height, 0x0e0a1c, 0.92).setDepth(4);
    this.resultText.setDepth(5);
    this.resultDetailsText.setDepth(5);
    this.resultText.setText(won ? 'Зелье готово!' : 'Котёл остыл!');
    this.resultText.setColor(won ? '#22c55e' : '#ef4444');
    this.resultDetailsText.setText(
      won
        ? `Вы собрали ${GAME_SETTINGS.ingredientsNeeded} ингредиентов и приготовили зелье.`
        : 'Поражение: тепло котла закончилось раньше, чем вы собрали ингредиенты.',
    );

    const button = this.add
      .container(this.scale.width / 2, this.scale.height / 2 + 120)
      .setDepth(5)
      .setSize(280, 72)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.scene.restart());
    const buttonBackground = this.add.rectangle(0, 0, 280, 72, 0x7c3aed)
      .setStrokeStyle(3, 0xddd6fe);
    button.add([
      buttonBackground,
      this.add.text(0, 0, 'ИГРАТЬ СНОВА', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '24px',
        color: '#ffffff',
        fontStyle: 'bold',
      }).setOrigin(0.5),
    ]);
    button.on('pointerover', () => buttonBackground.setFillStyle(0x6d28d9));
    button.on('pointerout', () => buttonBackground.setFillStyle(0x7c3aed));
  }
}

