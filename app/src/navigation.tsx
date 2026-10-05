import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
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
import { OrderListScreen, ShopScreen, InvoicesScreen, FeedbackScreen, SettingsScreen, HelpScreen } from './screens/PlaceholderScreens';
import { MyVehiclesScreen, VehicleDetailsScreen, AddVehicleScreen } from './screens/VehicleScreens';
import { ActivateQRScreen } from './screens/ActivateQRScreen';
import { CallLimitScreen, ViewETagScreen, DemoScreen } from './screens/InfoScreens';
import { MyProfileScreen } from './screens/MyProfileScreen';
import { EditProfileScreen } from './screens/EditProfileScreen';
import { VehicleSheetScreen } from './screens/VehicleSheetScreen';
import { QRScannerScreen } from './screens/QRScannerScreen';
import type { Vehicle } from './api/home';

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
  QRScanner: { purpose?: 'activate' } | undefined;
  MyProfile: undefined;
  EditProfile: undefined;
  Invoices: undefined;
  Feedback: undefined;
  Settings: undefined;
  Help: undefined;
};

const AuthStack = createNativeStackNavigator<AuthStackParams>();
const AppStack = createNativeStackNavigator<AppStackParams>();
const Tab = createBottomTabNavigator();

// ScanQR is a slot for the elevated centre button; it opens the root-level QRScanner and is never rendered.
const Nothing = () => null;

function Tabs() {
  return (
    <Tab.Navigator tabBar={(p) => <BottomNavigation {...p} />} screenOptions={{ headerShown: false }}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Calls" component={CallsScreen} />
      <Tab.Screen name="ScanQR" component={Nothing} />
      <Tab.Screen name="OrderList" component={OrderListScreen} />
      <Tab.Screen name="Shop" component={ShopScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { status, pending } = useAuth();
  if (status === 'loading') return <SplashScreen />;
  return (
    <NavigationContainer>
      {status === 'signedIn' ? (
        <AppStack.Navigator screenOptions={{ headerShown: false }}>
          <AppStack.Screen name="Tabs" component={Tabs} />
          <AppStack.Screen name="VehicleDetails" component={VehicleDetailsScreen} />
          <AppStack.Screen name="VehicleSheet" component={VehicleSheetScreen} options={{ presentation: 'transparentModal', animation: 'none' }} />
          <AppStack.Screen name="ActivateQR" component={ActivateQRScreen} />
          <AppStack.Screen name="AddVehicle" component={AddVehicleScreen} />
          <AppStack.Screen name="MyVehicles" component={MyVehiclesScreen} />
          <AppStack.Screen name="Demo" component={DemoScreen} />
          <AppStack.Screen name="CallLimit" component={CallLimitScreen} />
          <AppStack.Screen name="ViewETag" component={ViewETagScreen} />
          <AppStack.Screen name="Notifications" component={NotificationsScreen} />
          <AppStack.Screen name="MyProfile" component={MyProfileScreen} />
          <AppStack.Screen name="EditProfile" component={EditProfileScreen} />
          <AppStack.Screen name="Invoices" component={InvoicesScreen} />
          <AppStack.Screen name="Feedback" component={FeedbackScreen} />
          <AppStack.Screen name="Settings" component={SettingsScreen} />
          <AppStack.Screen name="Help" component={HelpScreen} />
          <AppStack.Screen name="QRScanner" component={QRScannerScreen} options={{ presentation: 'fullScreenModal' }} />
        </AppStack.Navigator>
      ) : (
        <AuthStack.Navigator initialRouteName={pending ? 'VerifyOtp' : 'Login'} screenOptions={{ headerShown: false }}>
          <AuthStack.Screen name="Login" component={LoginScreen} />
          <AuthStack.Screen name="VerifyOtp" component={OtpScreen} initialParams={pending ?? undefined} />
        </AuthStack.Navigator>
      )}
    </NavigationContainer>
  );
}
