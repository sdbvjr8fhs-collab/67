import Phaser from 'phaser';
import type { AttackDef, SkillSlot, SummonDefinition, SummonPassive } from '../data/classes';
import type { CombatTarget } from './combat/types';
import { StatusEffectManager, type StatusEffectDef } from './StatusEffects';
import { CONSTANTS } from '../constants';
import { createGameText } from '../ui/createGameText';

export interface SummonerOwner extends Phaser.Physics.Arcade.Sprite {
  getAttackBase(): number;
  getDefense(): number;
  getMaxHp(): number;
  getClassDefinition(): { moveSpeed: number };
  getMp(): number;
  spendMp(amount: number): boolean;
  emit(event: string, ...args: any[]): boolean;
}

interface SummonSnapshot {
  attack: number;
  defense: number;
  maxHp: number;
  moveSpeed: number;
}

const ATTACK_RANGE = 76;
const ATTACK_INTERVAL = 900;
const CONTACT_INVULNERABILITY = 650;

const SUMMON_COLORS: Record<SummonDefinition['id'], number> = {
  'steel-guardian': 0x95a5a6,
  'thunder-spirit': 0xf4d03f,
  'black-cat': 0x5b2c6f,
  'fire-dragon': 0xe74c3c
};

class SummonedCreature extends Phaser.Physics.Arcade.Sprite {
  private hp: number;
  private readonly maxHp: number;
  private readonly damage: number;
  private readonly defense: number;
  private readonly moveSpeed: number;
  private readonly attackInterval: number;
  private attackTimer = 0;
  private contactInvulnerability = 0;
  private readonly statuses: StatusEffectManager;
  private readonly hpBar: Phaser.GameObjects.Graphics;
  private readonly nameLabel: Phaser.GameObjects.Text;
  private isAlive = true;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly definition: SummonDefinition,
    stats: SummonSnapshot,
    private readonly getTargets: () => CombatTarget[]
  ) {
    const textureKey = SummonedCreature.ensureTexture(scene, definition.id);
    super(scene, x, y, textureKey);
    this.maxHp = Math.max(1, Math.round(stats.maxHp * definition.healthMultiplier));
    this.hp = this.maxHp;
    this.damage = Math.max(1, Math.round(stats.attack * definition.damageMultiplier));
    this.defense = Math.max(0, stats.defense * definition.defenseMultiplier);
    this.moveSpeed = stats.moveSpeed * definition.speedMultiplier;
    this.attackInterval = ATTACK_INTERVAL / definition.speedMultiplier;
    this.statuses = new StatusEffectManager((type, potency) => {
      if (type === 'burn' || type === 'poison') this.takeDamage(potency, this.x, { knockback: 0 });
    });
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(35).setCollideWorldBounds(true).setBounce(0.05);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(36, 42).setAllowGravity(true).setMaxVelocity(Math.max(this.moveSpeed, 1), 10000);
    this.hpBar = scene.add.graphics().setDepth(36);
    this.nameLabel = createGameText(scene, x, y - 34, definition.name, {
      fontSize: '12px', color: '#ffffff', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
      padding: { x: 3, y: 4 }
    }).setOrigin(0.5).setDepth(37);
  }

  public updateCreature(delta: number) {
    if (!this.isAlive) return;
    this.statuses.update(delta);
    if (!this.isAlive) return;
    this.contactInvulnerability = Math.max(0, this.contactInvulnerability - delta);
    this.attackTimer = Math.max(0, this.attackTimer - delta);

    const target = this.findTarget();
    const body = this.body as Phaser.Physics.Arcade.Body;
    const frenzy = this.getFrenzyMultiplier();
    const currentSpeed = this.moveSpeed * frenzy.speed;
    body.setMaxVelocity(Math.max(currentSpeed, 1), 10000);

    if (!target || this.statuses.isStunned()) {
      this.setVelocityX(0);
    } else {
      const distance = Phaser.Math.Distance.Between(this.x, this.y, target.x, target.y);
      if (distance <= ATTACK_RANGE) {
        this.setVelocityX(0);
        if (this.attackTimer <= 0) {
          this.attack(target, frenzy.damage);
          this.attackTimer = this.attackInterval / frenzy.speed;
        }
      } else {
        const direction = Math.sign(target.x - this.x);
        this.setVelocityX(direction * currentSpeed);
        this.setFlipX(direction < 0);
      }
    }
    this.drawHealthBar();
    this.nameLabel.setPosition(this.x, this.y - 36);
  }

  public takeDamage(rawDamage: number, attackerX: number, options: { knockback?: number } = {}) {
    if (!this.isAlive || this.contactInvulnerability > 0 || rawDamage <= 0) return;
    const amount = Math.max(1, Math.round(rawDamage * 100 / (100 + this.defense)));
    this.hp = Math.max(0, this.hp - amount);
    this.contactInvulnerability = CONTACT_INVULNERABILITY;
    if ((options.knockback ?? 1) > 0) {
      this.setVelocity(Math.sign(this.x - attackerX || 1) * 90, -80);
    }
    this.setTintFill(0xffffff);
    this.scene.time.delayedCall(90, () => {
      if (this.active && this.isAlive) this.clearTint();
    });

    const passive = this.definition.passive;
    if (passive.kind === 'heal-on-hit' && Phaser.Math.FloatBetween(0, 1) < passive.chance && this.hp > 0) {
      const healed = Math.min(this.maxHp - this.hp, Math.round(this.maxHp * passive.healRatio));
      this.hp += healed;
      if (healed > 0) this.showFloatText(`+${healed}`, '#82e0aa');
    }
    if (this.hp <= 0) this.destroy();
  }

  public applyStatus(def: StatusEffectDef) {
    if (this.isAlive) this.statuses.apply(def);
  }

  public override destroy(fromScene?: boolean) {
    this.isAlive = false;
    this.statuses?.clear();
    this.hpBar?.destroy();
    this.nameLabel?.destroy();
    super.destroy(fromScene);
  }

  private findTarget(): CombatTarget | undefined {
    let nearest: CombatTarget | undefined;
    let nearestDistance = Infinity;
    this.getTargets().forEach((candidate) => {
      if (!candidate.active || !candidate.visible || !candidate.getIsAlive()) return;
      const distance = Phaser.Math.Distance.Between(this.x, this.y, candidate.x, candidate.y);
      if (distance < nearestDistance) {
        nearest = candidate;
        nearestDistance = distance;
      }
    });
    return nearest;
  }

  private attack(target: CombatTarget, damageMultiplier: number) {
    if (!target.active || !target.getIsAlive()) return;
    target.takeDamage(Math.round(this.damage * damageMultiplier), this.x, { knockback: 0.15 });
    const passive: SummonPassive = this.definition.passive;
    if (passive.kind === 'stun-on-attack' && Phaser.Math.FloatBetween(0, 1) < passive.chance) {
      target.applyStatus({ type: 'stun', duration: passive.duration, potency: 1 });
    } else if (passive.kind === 'burn-on-attack') {
      target.applyStatus({
        type: 'burn', duration: passive.duration,
        potency: Math.max(1, Math.round(this.damage * passive.damageRatio)),
        tickInterval: passive.tickInterval
      });
    }
    this.setTint(SUMMON_COLORS[this.definition.id]);
    this.scene.time.delayedCall(100, () => {
      if (this.active && this.isAlive) this.clearTint();
    });
  }

  private getFrenzyMultiplier(): { damage: number; speed: number } {
    const passive = this.definition.passive;
    if (passive.kind !== 'low-health-frenzy' || this.hp / this.maxHp >= passive.threshold) {
      return { damage: 1, speed: 1 };
    }
    return { damage: 1 + passive.damageBonus, speed: 1 + passive.speedBonus };
  }

  private drawHealthBar() {
    this.hpBar.clear();
    const width = 42;
    const x = this.x - width / 2;
    const y = this.y - 28;
    this.hpBar.fillStyle(0x000000, 0.8).fillRect(x, y, width, 5);
    this.hpBar.fillStyle(0x2ecc71, 1).fillRect(x, y, width * (this.hp / this.maxHp), 5);
  }

  private showFloatText(text: string, color: string) {
    const label = createGameText(this.scene, this.x, this.y - 42, text, {
      fontSize: '14px', color, fontStyle: 'bold', stroke: '#000000', strokeThickness: 3
    }).setOrigin(0.5).setDepth(40);
    this.scene.tweens.add({ targets: label, y: label.y - 25, alpha: 0, duration: 500, onComplete: () => label.destroy() });
  }

  private static ensureTexture(scene: Phaser.Scene, id: SummonDefinition['id']): string {
    const key = `summon_${id}`;
    if (scene.textures.exists(key)) return key;
    const graphics = scene.make.graphics({ x: 0, y: 0 });
    const color = SUMMON_COLORS[id];
    graphics.fillStyle(color, 1);
    if (id === 'steel-guardian') {
      graphics.fillRoundedRect(2, 4, 40, 44, 8);
      graphics.fillStyle(0xd5d8dc, 1).fillRect(8, 12, 28, 8).fillRect(8, 29, 10, 16).fillRect(26, 29, 10, 16);
      graphics.fillStyle(0x17202a, 1).fillRect(11, 15, 5, 3).fillRect(27, 15, 5, 3);
    } else if (id === 'thunder-spirit') {
      graphics.fillCircle(22, 25, 19);
      graphics.fillStyle(0xffffff, 0.95).fillTriangle(24, 2, 13, 26, 23, 24).fillTriangle(22, 24, 32, 23, 17, 48);
      graphics.fillStyle(0x17202a, 1).fillCircle(16, 23, 2).fillCircle(29, 23, 2);
    } else if (id === 'black-cat') {
      graphics.fillEllipse(22, 28, 38, 30).fillTriangle(5, 17, 8, 1, 17, 14).fillTriangle(27, 14, 37, 1, 40, 18);
      graphics.fillStyle(0xf7dc6f, 1).fillEllipse(15, 24, 6, 9).fillEllipse(29, 24, 6, 9);
      graphics.fillStyle(0x17202a, 1).fillEllipse(15, 24, 2, 6).fillEllipse(29, 24, 2, 6);
    } else {
      graphics.fillEllipse(22, 27, 38, 30).fillTriangle(6, 25, 2, 6, 19, 17).fillTriangle(25, 17, 42, 6, 38, 26);
      graphics.fillStyle(0xf7dc6f, 1).fillCircle(15, 23, 3).fillCircle(29, 23, 3).fillTriangle(5, 4, 10, 0, 12, 14);
      graphics.fillStyle(0x17202a, 1).fillCircle(15, 23, 1).fillCircle(29, 23, 1);
    }
    graphics.generateTexture(key, 44, 50);
    graphics.destroy();
    return key;
  }
}

/** 召喚師專用：技能讀條、左鍵選點及召喚物生命週期。 */
export class SummonerSystem {
  private readonly group: Phaser.Physics.Arcade.Group;
  private readonly cooldowns: Record<'skillOne' | 'skillTwo' | 'skillThree' | 'ultimate', number> = {
    skillOne: 0, skillTwo: 0, skillThree: 0, ultimate: 0
  };
  private cast?: { slot: 'skillOne' | 'skillTwo' | 'skillThree' | 'ultimate'; skill: AttackDef; elapsed: number; target?: { x: number; y: number } };
  private castBar?: Phaser.GameObjects.Graphics;
  private castLabel?: Phaser.GameObjects.Text;
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly owner: SummonerOwner,
    private readonly getTargets: () => CombatTarget[],
    solidPlatforms: Phaser.Physics.Arcade.StaticGroup,
    oneWayPlatforms: Phaser.Physics.Arcade.StaticGroup,
    monsters: Phaser.Physics.Arcade.Group,
    bosses: Phaser.Physics.Arcade.Group
  ) {
    this.group = scene.physics.add.group({ runChildUpdate: false });
    scene.physics.add.collider(this.group, solidPlatforms);
    scene.physics.add.collider(this.group, oneWayPlatforms);
    scene.physics.add.overlap(this.group, monsters, (summon, enemy) => {
      const monster = enemy as Phaser.GameObjects.Sprite & { getIsAlive?: () => boolean; getIsHitStunned?: () => boolean; getIsStunned?: () => boolean };
      const creature = summon as SummonedCreature;
      if (monster.getIsAlive?.() && !monster.getIsHitStunned?.() && !monster.getIsStunned?.()) {
        creature.takeDamage(CONSTANTS.MONSTER_ATTACK, monster.x, { knockback: 0 });
      }
    });
    scene.physics.add.overlap(this.group, bosses, (summon, enemy) => {
      const boss = enemy as CombatTarget & { getContactDamage?: () => number };
      if (boss.getIsAlive()) {
        (summon as SummonedCreature).takeDamage(boss.getContactDamage?.() ?? CONSTANTS.MONSTER_ATTACK, boss.x, { knockback: 0 });
      }
    });
  }

  public request(slot: SkillSlot, skill: AttackDef): boolean {
    if (this.destroyed || this.cast || !skill.summon || this.getCooldownRemaining(slot) > 0 || this.owner.getMp() < skill.mpCost) return false;
    if (!this.scene.sys.isActive()) return false;
    const summonSlot = slot as 'skillOne' | 'skillTwo' | 'skillThree' | 'ultimate';
    this.cast = { slot: summonSlot, skill, elapsed: 0 };
    this.castBar = this.scene.add.graphics().setDepth(120);
    this.castLabel = createGameText(this.scene, this.owner.x, this.owner.y, `${skill.name} 讀條中`, {
      fontSize: '13px', color: '#d6eaf8', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3,
      padding: { x: 4, y: 6 }
    }).setOrigin(0.5, 1).setDepth(121);
    this.drawCastBar();
    return true;
  }

  public update(delta: number) {
    if (this.destroyed) return;
    (Object.keys(this.cooldowns) as Array<keyof typeof this.cooldowns>).forEach((slot) => {
      this.cooldowns[slot] = Math.max(0, this.cooldowns[slot] - delta);
    });
    this.group.getChildren().forEach((child) => (child as SummonedCreature).updateCreature(delta));
    if (!this.cast) return;
    this.cast.elapsed = Math.min(this.cast.skill.castTime, this.cast.elapsed + delta);
    if (this.cast.elapsed >= this.cast.skill.castTime) {
      if (this.cast.target) this.completeCast(this.cast.target);
      else this.castLabel?.setText(`${this.cast.skill.name}｜左鍵選擇召喚位置`);
    }
    this.drawCastBar();
  }

  public confirmAt(x: number, y: number): boolean {
    if (!this.cast || this.destroyed) return false;
    const target = {
      x: Phaser.Math.Clamp(x, 16, CONSTANTS.WORLD_WIDTH - 16),
      y: Phaser.Math.Clamp(y, 16, CONSTANTS.WORLD_HEIGHT - 40)
    };
    if (this.cast.elapsed < this.cast.skill.castTime) {
      this.cast.target = target;
      this.castLabel?.setText(`${this.cast.skill.name}｜位置已選，讀條完成後召喚`);
      return true;
    }
    this.completeCast(target);
    return true;
  }

  public isCasting(): boolean {
    return this.cast !== undefined;
  }

  public getCooldownRemaining(slot: SkillSlot): number {
    if (slot === 'basic') return 0;
    return this.cooldowns[slot as keyof typeof this.cooldowns] ?? 0;
  }

  public interrupt() {
    if (!this.cast) return false;
    const { x, y } = this.owner;
    this.cancelCast();
    const text = createGameText(this.scene, x, y - 60, '被打斷！', {
      fontSize: '16px', color: '#ff6b6b', fontStyle: 'bold', stroke: '#000000', strokeThickness: 3
    }).setOrigin(0.5).setDepth(160);
    this.scene.tweens.add({ targets: text, y: text.y - 25, alpha: 0, duration: 650, onComplete: () => text.destroy() });
    return true;
  }

  public destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    this.cancelCast();
    this.group.clear(true, true);
    this.group.destroy(true);
  }

  private completeCast(target: { x: number; y: number }) {
    const current = this.cast;
    if (!current || !current.skill.summon || !this.owner.spendMp(current.skill.mpCost)) {
      this.cancelCast();
      return;
    }
    const definition = current.skill.summon;
    const old = this.group.getChildren().filter((child) => child.getData('summonId') === definition.id);
    old.forEach((child) => this.group.remove(child, true, true));

    const summon = new SummonedCreature(this.scene, target.x, target.y, definition, {
      attack: this.owner.getAttackBase(),
      defense: this.owner.getDefense(),
      maxHp: this.owner.getMaxHp(),
      moveSpeed: this.owner.getClassDefinition().moveSpeed
    }, this.getTargets);
    summon.setData('summonId', definition.id);
    this.group.add(summon);
    this.cooldowns[current.slot] = current.skill.cooldown;
    this.cancelCast();
    this.owner.emit('item-message', `${definition.name} 已召喚`);
  }

  private drawCastBar() {
    if (!this.cast || !this.castBar || !this.castLabel) return;
    const width = 74;
    const height = 8;
    const x = this.owner.x - width / 2;
    const y = this.owner.y - CONSTANTS.PLAYER_HEIGHT / 2 - 28;
    const progress = Phaser.Math.Clamp(this.cast.elapsed / Math.max(1, this.cast.skill.castTime), 0, 1);
    this.castBar.clear();
    this.castBar.fillStyle(0x000000, 0.82).fillRect(x - 1, y - 1, width + 2, height + 2);
    this.castBar.fillStyle(0x9b59b6, 1).fillRect(x, y, width * progress, height);
    this.castLabel.setPosition(this.owner.x, y - 2);
  }

  private cancelCast() {
    this.cast = undefined;
    if (this.castBar?.scene) this.castBar.destroy();
    if (this.castLabel?.scene) this.castLabel.destroy();
    this.castBar = undefined;
    this.castLabel = undefined;
  }
}