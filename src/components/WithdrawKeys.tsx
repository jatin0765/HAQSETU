import { useState } from 'react';

/** Deck: withdrawal is "0, then 1" — 0 only asks, 1 confirms. */
export default function WithdrawKeys({ style, onConfirm }: { style: React.CSSProperties; onConfirm: () => void }) {
    const [armed, setArmed] = useState(false);
    if (!armed) return <button style={style} onClick={() => setArmed(true)}>0 — Withdraw consent</button>;
    return (
        <span style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap', fontSize: '12px', color: '#e3972f' }}>
            Anumati wapas leni hai?
            <button style={style} onClick={() => { setArmed(false); onConfirm(); }}>1 — Confirm withdrawal</button>
            <button style={style} onClick={() => setArmed(false)}>2 — Keep consent</button>
        </span>
    );
}
