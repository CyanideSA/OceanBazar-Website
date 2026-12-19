import React from 'react';
import { Tabs } from 'expo-router';
import { BookOpen, Grid2X2, Home, ShoppingBag, User } from 'lucide-react-native';
import { STOREFRONT_COLORS } from '@bloomingbuy/design-system';
import { useStoreApp } from '../../src/stores/useStoreApp';

export default function TabsLayout() {
  const { locale, cart } = useStoreApp();
  const isBn = locale === 'bn';
  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: STOREFRONT_COLORS.cta,
        tabBarInactiveTintColor: STOREFRONT_COLORS.textMuted,
        tabBarStyle: {
          backgroundColor: STOREFRONT_COLORS.surface,
          borderTopColor: STOREFRONT_COLORS.border,
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: isBn ? 'হোম' : 'Home',
          tabBarIcon: ({ color, size }) => <Home size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          title: isBn ? 'শপ' : 'Shop',
          tabBarIcon: ({ color, size }) => <Grid2X2 size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="blog"
        options={{
          title: isBn ? 'ব্লগ' : 'Blog',
          tabBarIcon: ({ color, size }) => <BookOpen size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: isBn ? 'কার্ট' : 'Cart',
          tabBarBadge: cartCount > 0 ? cartCount : undefined,
          tabBarBadgeStyle: { backgroundColor: STOREFRONT_COLORS.cta, color: '#FFFFFF' },
          tabBarIcon: ({ color, size }) => <ShoppingBag size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: isBn ? 'অ্যাকাউন্ট' : 'Account',
          tabBarIcon: ({ color, size }) => <User size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}
