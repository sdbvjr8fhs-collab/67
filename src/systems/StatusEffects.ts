export type StatusType =
  | 'poison' // 中毒：每隔 tickInterval 造成 potency 點傷害
  | 'slow' // 減速：potency = 減少的移動速度比例 (0~1)
  | 'defense-down' // 降防：potency = 額外承受傷害比例
  | 'shield' // 護盾：potency = 可吸收的傷害量
  | 'damage-reduction' // 減傷：potency = 減少承受傷害比例
  | 'regen' // 回復：每隔 tickInterval 回復 potency 點 HP
  | 'attack-up'; // 攻擊提升：potency = 額外傷害比例

export interface StatusEffectDef {
  type: StatusType;
  /** 持續時間（毫秒） */
  duration: number;
  potency: number;
  /** 週期效果（poison / regen）的間隔，預設 1000 毫秒 */
  tickInterval?: number;
}

export interface StatusMeta {
  label: string;
  color: number;
  isDebuff: boolean;
}

export const STATUS_META: Record<StatusType, StatusMeta> = {
  poison: { label: '中毒', color: 0x58d68d, isDebuff: true },
  slow: { label: '減速', color: 0x5dade2, isDebuff: true },
  'defense-down': { label: '降防', color: 0xe67e22, isDebuff: true },
  shield: { label: '護盾', color: 0x85c1e9, isDebuff: false },
  'damage-reduction': { label: '減傷', color: 0xf7dc6f, isDebuff: false },
  regen: { label: '回復', color: 0x82e0aa, isDebuff: false },
  'attack-up': { label: '攻擊提升', color: 0xec7063, isDebuff: false }
};

interface ActiveStatus {
  def: StatusEffectDef;
  remaining: number;
  tickTimer: number;
  shieldLeft: number;
}

export type StatusTickHandler = (type: StatusType, potency: number) => void;

const PERIODIC_TYPES: ReadonlySet<StatusType> = new Set<StatusType>(['poison', 'regen']);

/**
 * Buff / Debuff 管理器（玩家、怪物、Boss 共用）。
 * 完全以 update(delta) 累計時間，不使用 Phaser 計時器，因此 scene.restart() 後不會留下殘餘計時。
 */
export class StatusEffectManager {
  private readonly active = new Map<StatusType, ActiveStatus>();

  constructor(private readonly onTick?: StatusTickHandler) {}

  public apply(def: StatusEffectDef) {
    if (!(def.duration > 0)) return;
    const current = this.active.get(def.type);
    // 較弱且較短的同類效果不覆蓋現有效果；否則刷新
    if (current && def.potency < current.def.potency && current.remaining > def.duration) return;
    this.active.set(def.type, {
      def: { ...def },
      remaining: def.duration,
      tickTimer: current?.tickTimer ?? 0,
      shieldLeft: def.type === 'shield' ? def.potency : 0
    });
  }

  public update(delta: number) {
    if (this.active.size === 0) return;
    for (const [type, status] of [...this.active]) {
      const step = Math.min(delta, status.remaining);
      status.remaining -= step;

      if (PERIODIC_TYPES.has(type)) {
        const interval = Math.max(100, status.def.tickInterval ?? 1000);
        status.tickTimer += step;
        while (status.tickTimer >= interval) {
          status.tickTimer -= interval;
          this.onTick?.(type, status.def.potency);
        }
      }

      if (status.remaining <= 0 || (type === 'shield' && status.shieldLeft <= 0)) {
        this.active.delete(type);
      }
    }
  }

  public has(type: StatusType): boolean {
    return this.active.has(type);
  }

  public getSpeedMultiplier(): number {
    const slow = this.active.get('slow')?.def.potency ?? 0;
    return Math.max(0.15, 1 - slow);
  }

  public getDamageTakenMultiplier(): number {
    const defenseDown = this.active.get('defense-down')?.def.potency ?? 0;
    const reduction = this.active.get('damage-reduction')?.def.potency ?? 0;
    return Math.max(0.1, (1 + defenseDown) * (1 - reduction));
  }

  public getDamageDealtMultiplier(): number {
    return 1 + (this.active.get('attack-up')?.def.potency ?? 0);
  }

  public getShield(): number {
    return this.active.get('shield')?.shieldLeft ?? 0;
  }

  /** 護盾吸收傷害，回傳吸收後剩餘需承受的傷害。 */
  public absorb(amount: number): number {
    const shield = this.active.get('shield');
    if (!shield || amount <= 0) return amount;
    const absorbed = Math.min(shield.shieldLeft, amount);
    shield.shieldLeft -= absorbed;
    if (shield.shieldLeft <= 0) this.active.delete('shield');
    return amount - absorbed;
  }

  public list(): Array<{ type: StatusType; remaining: number }> {
    return [...this.active].map(([type, status]) => ({ type, remaining: status.remaining }));
  }

  public getSummary(): string {
    if (this.active.size === 0) return '無';
    return this.list()
      .map(({ type, remaining }) => `${STATUS_META[type].label}${(remaining / 1000).toFixed(1)}s`)
      .join(' ');
  }

  public clear() {
    this.active.clear();
  }
}
