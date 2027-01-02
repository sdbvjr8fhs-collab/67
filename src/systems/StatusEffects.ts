export type StatusType =
  | 'poison' // 中毒（毒氣）：每隔 tickInterval 造成 potency 點傷害
  | 'slow' // 減速：potency = 減少的移動速度比例 (0~1)
  | 'defense-down' // 降防：potency = 額外承受傷害比例
  | 'shield' // 護盾：potency = 可吸收的傷害量
  | 'damage-reduction' // 減傷：potency = 減少承受傷害比例
  | 'regen' // 回復：每隔 tickInterval 回復 potency 點 HP
  | 'attack-up' // 攻擊提升：potency = 額外傷害比例
  | 'stun' // 僵直：期間無法移動與攻擊（結束後有短暫免疫，避免無限控場）
  | 'burn' // 灼燒：每隔 tickInterval 造成 potency 點傷害
  | 'weaken'; // 虛弱：potency = 降低比例，mode 指定降攻擊或降防禦

/** 虛弱的作用對象。 */
export type WeakenMode = 'attack' | 'defense';

/** 各狀態的刷新上限與免疫設定，集中於此方便調整。 */
export const STATUS_RULES = {
  /** 僵直結束後的免疫時間（毫秒） */
  stunImmunity: 1500,
  /** 持續時間上限（毫秒），避免重複刷新造成過長控場 */
  maxDuration: { stun: 2500, burn: 8000, poison: 10000, weaken: 8000 } as Partial<Record<StatusType, number>>
};

export interface StatusEffectDef {
  type: StatusType;
  /** 持續時間（毫秒） */
  duration: number;
  potency: number;
  /** 週期效果（poison / burn / regen）的間隔，預設 1000 毫秒 */
  tickInterval?: number;
  /** 僅 weaken 使用：降低攻擊力或防禦力，預設 attack */
  mode?: WeakenMode;
}

export interface StatusMeta {
  label: string;
  color: number;
  isDebuff: boolean;
}

export const STATUS_META: Record<StatusType, StatusMeta> = {
  poison: { label: '毒氣', color: 0x58d68d, isDebuff: true },
  slow: { label: '減速', color: 0x5dade2, isDebuff: true },
  'defense-down': { label: '降防', color: 0xe67e22, isDebuff: true },
  shield: { label: '護盾', color: 0x85c1e9, isDebuff: false },
  'damage-reduction': { label: '減傷', color: 0xf7dc6f, isDebuff: false },
  regen: { label: '回復', color: 0x82e0aa, isDebuff: false },
  'attack-up': { label: '攻擊提升', color: 0xec7063, isDebuff: false },
  stun: { label: '僵直', color: 0xf9e79f, isDebuff: true },
  burn: { label: '灼燒', color: 0xff6b35, isDebuff: true },
  weaken: { label: '虛弱', color: 0xa569bd, isDebuff: true }
};

interface ActiveStatus {
  def: StatusEffectDef;
  remaining: number;
  tickTimer: number;
  shieldLeft: number;
}

export type StatusTickHandler = (type: StatusType, potency: number) => void;

const PERIODIC_TYPES: ReadonlySet<StatusType> = new Set<StatusType>(['poison', 'burn', 'regen']);

/**
 * Buff / Debuff 管理器（玩家、怪物、Boss 共用）。
 * 完全以 update(delta) 累計時間，不使用 Phaser 計時器，因此 scene.restart() 後不會留下殘餘計時。
 */
export class StatusEffectManager {
  private readonly active = new Map<StatusType, ActiveStatus>();
  private stunImmunity = 0;

  constructor(private readonly onTick?: StatusTickHandler) {}

  /**
   * 套用狀態。刷新規則：
   * - 一般狀態：同類再次命中會刷新持續時間（不累加）；較弱且較長的既有效果不被覆蓋。
   * - 僵直：進行中只會延長到較長者；結束後有免疫時間。
   * - 持續時間受 STATUS_RULES.maxDuration 限制。
   */
  public apply(def: StatusEffectDef) {
    if (!(def.duration > 0)) return;
    const cap = STATUS_RULES.maxDuration[def.type];
    const duration = cap !== undefined ? Math.min(def.duration, cap) : def.duration;
    const current = this.active.get(def.type);

    if (def.type === 'stun') {
      if (this.stunImmunity > 0) return;
      if (current) {
        current.remaining = Math.max(current.remaining, duration);
        return;
      }
    } else if (
      current && current.def.mode === def.mode &&
      def.potency < current.def.potency && current.remaining > duration
    ) {
      return;
    }
    this.active.set(def.type, {
      def: { ...def, duration },
      remaining: duration,
      tickTimer: current?.tickTimer ?? 0,
      shieldLeft: def.type === 'shield' && Number.isFinite(def.potency) ? Math.max(0, def.potency) : 0
    });
  }

  public update(delta: number) {
    if (this.stunImmunity > 0) this.stunImmunity = Math.max(0, this.stunImmunity - delta);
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
        if (type === 'stun') this.stunImmunity = STATUS_RULES.stunImmunity;
      }
    }
  }

  public has(type: StatusType): boolean {
    return this.active.has(type);
  }

  public isStunned(): boolean {
    return this.active.has('stun');
  }

  public getSpeedMultiplier(): number {
    if (this.active.has('stun')) return 0;
    const slow = this.active.get('slow')?.def.potency ?? 0;
    return Math.max(0.15, 1 - slow);
  }

  public getDamageTakenMultiplier(): number {
    const defenseDown = this.active.get('defense-down')?.def.potency ?? 0;
    const reduction = this.active.get('damage-reduction')?.def.potency ?? 0;
    const weaken = this.active.get('weaken');
    const weakenDefense = weaken && weaken.def.mode === 'defense' ? weaken.def.potency : 0;
    return Math.max(0.1, (1 + defenseDown + weakenDefense) * (1 - reduction));
  }

  public getDamageDealtMultiplier(): number {
    const weaken = this.active.get('weaken');
    const weakenAttack = weaken && weaken.def.mode !== 'defense' ? weaken.def.potency : 0;
    return Math.max(0.2, 1 + (this.active.get('attack-up')?.def.potency ?? 0) - weakenAttack);
  }


  public getShield(): number {
    return this.active.get('shield')?.shieldLeft ?? 0;
  }

  /** 護盾吸收傷害，回傳吸收後剩餘需承受的傷害。 */
  public absorb(amount: number): number {
    if (!Number.isFinite(amount)) return 0;
    const incoming = Math.max(0, amount);
    if (incoming <= 0) return 0;

    const shield = this.active.get('shield');
    if (!shield) return incoming;

    shield.shieldLeft = Number.isFinite(shield.shieldLeft) ? Math.max(0, shield.shieldLeft) : 0;
    const absorbed = Math.min(shield.shieldLeft, incoming);
    shield.shieldLeft -= absorbed;
    if (shield.shieldLeft <= 0) this.active.delete('shield');
    return Math.max(0, incoming - absorbed);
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
    this.stunImmunity = 0;
  }
}
