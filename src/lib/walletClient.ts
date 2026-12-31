import { auth } from './firebase';

export interface WalletStatusResponse {
  configured: boolean;
}

export interface WalletSaveLinkResponse {
  configured: boolean;
  saveUrl?: string;
  error?: string;
}

export const walletClient = {
  async getStatus(): Promise<boolean> {
    try {
      const resp = await fetch('/api/wallet/status');
      if (!resp.ok) return false;
      const data = (await resp.json()) as WalletStatusResponse;
      return Boolean(data.configured);
    } catch {
      return false;
    }
  },

  async createSaveLink(cardToken: string): Promise<WalletSaveLinkResponse> {
    try {
      const resp = await fetch('/api/wallet/save-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardToken }),
      });
      const data = (await resp.json()) as WalletSaveLinkResponse;
      if (!resp.ok) {
        return {
          configured: Boolean(data.configured),
          error: data.error || 'Could not generate Google Wallet pass.',
        };
      }
      return data;
    } catch {
      return {
        configured: false,
        error: 'Unable to reach the Google Wallet signing service right now.',
      };
    }
  },

  /**
   * Called by the authenticated Barber Admin Dashboard after awarding a stamp or redeeming a reward
   * so the customer's saved Google Wallet pass updates automatically.
   */
  async syncCustomerPass(
    cardToken: string
  ): Promise<{ synced: boolean; reason?: string; error?: string }> {
    try {
      const user = auth.currentUser;
      if (!user) return { synced: false, reason: 'not_signed_in' };
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/wallet/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ cardToken }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        synced?: boolean;
        reason?: string;
        error?: string;
      };
      if (!resp.ok) {
        return { synced: false, error: data.error || 'Wallet sync failed' };
      }
      return { synced: Boolean(data.synced), reason: data.reason };
    } catch {
      return { synced: false, error: 'Network error during Wallet sync' };
    }
  },
};
