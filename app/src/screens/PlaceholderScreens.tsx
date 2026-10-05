import React from 'react';
import { ScreenShell, EmptyState } from '../components/ScreenShell';
import { IconName } from "../components/Icon";

const make = (title: string, icon: IconName, message: string, back = true) =>
  function Placeholder() {
    return (
      <ScreenShell title={title} back={back} tab={!back}>
        <EmptyState icon={icon} title={title} message={message} />
      </ScreenShell>
    );
  };

// Phase 3+ will replace these with real implementations (UI + navigation are already wired).
export const OrderListScreen = make('Order List', 'checkbox-outline', 'Your orders will appear here.', false);
export const ShopScreen = make('Shop Now', 'storefront-outline', 'The Carping shop is coming soon.', false);
export const InvoicesScreen = make('Invoices', 'download-outline', 'Your invoices will appear here.');
export const FeedbackScreen = make('Rate Us & Feedback', 'chatbox-outline', 'Feedback and ratings are coming soon.');
export const SettingsScreen = make('Settings', 'settings-outline', 'Account settings are coming soon.');
export const HelpScreen = make('Help & Support', 'help-circle-outline', 'Need help? Support chat is coming soon.');
