import '@stufftr/web';
import { html, LitElement } from 'lit';

class TestApp extends LitElement {
  override render() {
    return html`<str-post mode="compose"></str-post>
      <str-post-feed
        .kinds=${[1]}
        .limit=${5}
        .relays=${['wss://relay.example']}
      ></str-post-feed>`;
  }
}
customElements.define('test-app', TestApp);
