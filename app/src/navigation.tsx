import React, { useMemo } from 'react';
import { DarkTheme, DefaultTheme, NavigationContainer, NavigatorScreenParams } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useAuth } from './auth/AuthContext';
import { SplashScreen } from './screens/SplashScreen';
import { LoginScreen } from './screens/LoginScreen';
import { OtpScreen } from './screens/OtpScreen';
import { HomeScreen } from './screens/HomeScreen';
import { BottomNavigation } from './components/BottomNavigation';
import { CallsScreen } from './screens/CallsScreen';
import { NotificationsScreen } from './screens/NotificationsScreen';
import { InvoicesScreen, FeedbackScreen, SettingsScreen, HelpScreen } from './screens/PlaceholderScreens';
import { ShopScreen, ShopCheckoutScreen, ShopOrdersScreen } from './screens/ShopScreens';
import { MyVehiclesScreen, VehicleDetailsScreen, AddVehicleScreen } from './screens/VehicleScreens';
import { ActivateQRScreen } from './screens/ActivateQRScreen';
import { CallLimitScreen, ViewETagScreen, DemoScreen } from './screens/InfoScreens';
import { MyProfileScreen } from './screens/MyProfileScreen';
import { EditProfileScreen } from './screens/EditProfileScreen';
import { VehicleSheetScreen } from './screens/VehicleSheetScreen';
import { QRScannerScreen } from './screens/QRScannerScreen';
import { CreateAccountScreen } from './screens/CreateAccountScreen';
import { MessagesScreen } from './screens/MessagesScreen';
import { ChatScreen } from './screens/ChatScreen';
import { CallProvider } from './call/CallContext';
import type { Vehicle } from './api/home';
import type { Conversation } from './api/messages';
import { colors, fonts, ForceScheme, useTheme } from './theme';

const stackOptions = { headerShown: false, animation: 'slide_from_right', fullScreenGestureEnabled: true } as const;
// Sign-in, account setup and the camera keep the dark showroom look whatever the appearance setting.
const darkStack = { ...stackOptions, contentStyle: { backgroundColor: colors.dark } } as const;

function DarkQRScanner() {
  return <ForceScheme scheme="dark"><QRScannerScreen /></ForceScheme>;
}

export type AuthStackParams = {
  Login: undefined;
  VerifyOtp: { email: string; expiresAt: number; resendAt: number };
};

export type TabParams = { Home: undefined; Messages: undefined; Calls: undefined; Shop: undefined };

export type AppStackParams = {
  Tabs: NavigatorScreenParams<TabParams> | undefined;
  VehicleDetails: { vehicle: Vehicle };
  VehicleSheet: { vehicle: Vehicle };
  ActivateQR: { code?: string } | undefined;
  AddVehicle: undefined;
  MyVehicles: undefined;
  Demo: undefined;
  CallLimit: undefined;
  ViewETag: undefined;
  Notifications: undefined;
  Chat: { conversation: Conversation };
  QRScanner: { purpose?: 'activate' } | undefined;
  MyProfile: undefined;
  EditProfile: undefined;
  Invoices: undefined;
  ShopCheckout: undefined;
  ShopOrders: { placed?: string } | undefined;
  Feedback: undefined;
  Settings: undefined;
  Help: undefined;
};

const AuthStack = createNativeStackNavigator<AuthStackParams>();
const SetupStack = createNativeStackNavigator<{ CreateAccount: undefined }>();
const AppStack = createNativeStackNavigator<AppStackParams>();
const Tab = createBottomTabNavigator<TabParams>();

function Tabs() {
  const { colors: c } = useTheme();
  return (
    <Tab.Navigator tabBar={(p) => <BottomNavigation {...p} />} screenOptions={{ headerShown: false, animation: 'shift', sceneStyle: { backgroundColor: c.bg } }}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Messages" component={MessagesScreen} />
      <Tab.Screen name="Calls" component={CallsScreen} />
      <Tab.Screen name="Shop" component={ShopScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { status, pending, needsProfile } = useAuth();
  const t = useTheme();
  // Screens paint their own canvas; this just keeps the gap between transitions the same colour.
  const signedIn = status === 'signedIn' && !needsProfile;
  const bg = signedIn ? t.colors.bg : colors.dark;
  const navTheme = useMemo(() => {
    const base = signedIn && t.scheme === 'light' ? DefaultTheme : DarkTheme;
    // Each weight is its own font file, so weight stays 'normal' (Android would otherwise fake-bold it).
    const navFonts = {
      regular: { fontFamily: fonts.regular, fontWeight: 'normal' as const },
      medium: { fontFamily: fonts.medium, fontWeight: 'normal' as const },
      bold: { fontFamily: fonts.semibold, fontWeight: 'normal' as const },
      heavy: { fontFamily: fonts.bold, fontWeight: 'normal' as const },
    };
    return { ...base, fonts: navFonts, colors: { ...base.colors, background: bg, card: 'transparent', primary: t.colors.primaryDeep, text: t.colors.text, border: 'transparent' } };
  }, [signedIn, t, bg]);
  if (status === 'loading') return <ForceScheme scheme="dark"><SplashScreen /></ForceScheme>;
  return (
    <NavigationContainer theme={navTheme}>
      {status === 'signedIn' && needsProfile ? (
        // New account: finish sign-up (name) before entering the app.
        <ForceScheme scheme="dark">
        <SetupStack.Navigator screenOptions={darkStack}>
          <SetupStack.Screen name="CreateAccount" component={CreateAccountScreen} />
        </SetupStack.Navigator>
        </ForceScheme>
      ) : status === 'signedIn' ? (
        <CallProvider>
        <AppStack.Navigator screenOptions={{ ...stackOptions, contentStyle: { backgroundColor: bg } }}>
          <AppStack.Screen name="Tabs" component={Tabs} />
          <AppStack.Screen name="VehicleDetails" component={VehicleDetailsScreen} />
          <AppStack.Screen name="VehicleSheet" component={VehicleSheetScreen} options={{ presentation: 'containedTransparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' }, fullScreenGestureEnabled: false }} />
          <AppStack.Screen name="ActivateQR" component={ActivateQRScreen} />
          <AppStack.Screen name="AddVehicle" component={AddVehicleScreen} />
          <AppStack.Screen name="MyVehicles" component={MyVehiclesScreen} />
          <AppStack.Screen name="Demo" component={DemoScreen} />
          <AppStack.Screen name="CallLimit" component={CallLimitScreen} />
          <AppStack.Screen name="ViewETag" component={ViewETagScreen} />
          <AppStack.Screen name="Notifications" component={NotificationsScreen} />
          <AppStack.Screen name="Chat" component={ChatScreen} />
          <AppStack.Screen name="MyProfile" component={MyProfileScreen} />
          <AppStack.Screen name="EditProfile" component={EditProfileScreen} />
          <AppStack.Screen name="Invoices" component={InvoicesScreen} />
          <AppStack.Screen name="ShopCheckout" component={ShopCheckoutScreen} />
          <AppStack.Screen name="ShopOrders" component={ShopOrdersScreen} />
          <AppStack.Screen name="Feedback" component={FeedbackScreen} />
          <AppStack.Screen name="Settings" component={SettingsScreen} />
          <AppStack.Screen name="Help" component={HelpScreen} />
          <AppStack.Screen name="QRScanner" component={DarkQRScanner} options={{ presentation: 'fullScreenModal', animation: 'fade_from_bottom', fullScreenGestureEnabled: false }} />
        </AppStack.Navigator>
        </CallProvider>
      ) : (
        <ForceScheme scheme="dark">
        <AuthStack.Navigator initialRouteName={pending ? 'VerifyOtp' : 'Login'} screenOptions={darkStack}>
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="VerifyOtp" component={OtpScreen} initialParams={pending ?? undefined} />
        </AuthStack.Navigator>
        </ForceScheme>
      )}
    </NavigationContainer>
  );
}
