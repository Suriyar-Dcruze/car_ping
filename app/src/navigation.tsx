import React from 'react';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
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
import { ShopScreen, InvoicesScreen, FeedbackScreen, SettingsScreen, HelpScreen } from './screens/PlaceholderScreens';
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
import { colors } from './theme';

// Screens paint their own flat canvas; this just keeps the gap between transitions the same grey (dark for sign-in).
const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.bg, card: 'transparent', primary: colors.primaryDeep, text: colors.text, border: 'transparent' } };
const stackOptions = { headerShown: false, animation: 'slide_from_right', fullScreenGestureEnabled: true, contentStyle: { backgroundColor: colors.bg } } as const;

export type AuthStackParams = {
  Login: undefined;
  VerifyOtp: { mobile: string; expiresAt: number; resendAt: number };
};

export type AppStackParams = {
  Tabs: undefined;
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
  Feedback: undefined;
  Settings: undefined;
  Help: undefined;
};

const AuthStack = createNativeStackNavigator<AuthStackParams>();
const SetupStack = createNativeStackNavigator<{ CreateAccount: undefined }>();
const AppStack = createNativeStackNavigator<AppStackParams>();
const Tab = createBottomTabNavigator();

function Tabs() {
  return (
    <Tab.Navigator tabBar={(p) => <BottomNavigation {...p} />} screenOptions={{ headerShown: false, animation: 'shift', sceneStyle: { backgroundColor: colors.bg } }}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Messages" component={MessagesScreen} />
      <Tab.Screen name="Calls" component={CallsScreen} />
      <Tab.Screen name="Shop" component={ShopScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { status, pending, needsProfile } = useAuth();
  if (status === 'loading') return <SplashScreen />;
  return (
    <NavigationContainer theme={theme}>
      {status === 'signedIn' && needsProfile ? (
        // New account: finish sign-up (name) before entering the app.
        <SetupStack.Navigator screenOptions={{ ...stackOptions, contentStyle: { backgroundColor: colors.dark } }}>
          <SetupStack.Screen name="CreateAccount" component={CreateAccountScreen} />
        </SetupStack.Navigator>
      ) : status === 'signedIn' ? (
        <CallProvider>
        <AppStack.Navigator screenOptions={stackOptions}>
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
          <AppStack.Screen name="Feedback" component={FeedbackScreen} />
          <AppStack.Screen name="Settings" component={SettingsScreen} />
          <AppStack.Screen name="Help" component={HelpScreen} />
          <AppStack.Screen name="QRScanner" component={QRScannerScreen} options={{ presentation: 'fullScreenModal', animation: 'fade_from_bottom', fullScreenGestureEnabled: false }} />
        </AppStack.Navigator>
        </CallProvider>
      ) : (
        <AuthStack.Navigator initialRouteName={pending ? 'VerifyOtp' : 'Login'} screenOptions={{ ...stackOptions, contentStyle: { backgroundColor: colors.dark } }}>
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="VerifyOtp" component={OtpScreen} initialParams={pending ?? undefined} />
        </AuthStack.Navigator>
      )}
    </NavigationContainer>
  );
}
