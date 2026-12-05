import { Component, ReactNode } from 'react';

export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() {
        if (!this.state.failed) return this.props.children;
        return (
            <div role="alert" style={{ fontFamily: 'sans-serif', padding: '40px', textAlign: 'center' }}>
                <h2>Something went wrong / कुछ गड़बड़ हो गई</h2>
                <p>Your saved demo data has not been deleted. Crop-insurance helpline: 14447.</p>
                <button onClick={() => window.location.reload()} style={{ marginRight: 8 }}>Reload</button>
                <button onClick={() => { try { Object.keys(window.localStorage).filter((k) => k.startsWith('haqsetu:')).forEach((k) => window.localStorage.removeItem(k)); } catch { /* storage unavailable */ } window.location.reload(); }}>Reset demo data and reload</button>
                <p style={{ fontSize: 13, color: '#666' }}>Reset clears this browser's demo cases, consent and logs (synthetic data only). Recorded voice clips and speech-test results are kept.</p>
            </div>
        );
    }
}
