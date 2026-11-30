import React, { useEffect } from 'react';
import { View, StyleSheet, Animated, Easing, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as ExpoSplashScreen from 'expo-splash-screen';
import { Image } from 'expo-image';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types';
import { colors } from '../theme';
import { AppText } from '../components/AppText';

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

export const SplashScreen: React.FC<Props> = ({ navigation }) => {
  const [fadeAnim] = React.useState(new Animated.Value(0));
  const [scaleAnim] = React.useState(new Animated.Value(0.8));
  const [textOpacity] = React.useState(new Animated.Value(0));
  const [slideAnim] = React.useState(new Animated.Value(50));

  useEffect(() => {
    let active = true;
    let navTimer: ReturnType<typeof setTimeout> | null = null;

    ExpoSplashScreen.preventAutoHideAsync().catch(() => {});

    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 1,
        duration: 1000,
        easing: Easing.out(Easing.back(1.5)),
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 800,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(600),
      Animated.timing(textOpacity, {
        toValue: 1,
        duration: 600,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      if (!active) return;
      navTimer = setTimeout(async () => {
        if (!active) return;
        try {
          await ExpoSplashScreen.hideAsync();
        } catch {}
        if (active) navigation.replace('Home');
      }, 2500);
    });

    return () => {
      active = false;
      if (navTimer) clearTimeout(navTimer);
    };
  }, [navigation, fadeAnim, scaleAnim, slideAnim, textOpacity]);

  const logoStyle = {
    opacity: fadeAnim,
    transform: [{ scale: scaleAnim }],
  };

  const textStyle = {
    opacity: textOpacity,
    transform: [{ translateY: slideAnim }],
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={colors.ink} translucent />

      <Animated.View style={[styles.logoWrapper, logoStyle]}>
        <Image
          source={require('../../assets/LOGO.png')}
          style={styles.logo}
          contentFit="contain"
          transition={300}
        />
      </Animated.View>

      <Animated.View style={[styles.textContainer, textStyle]}>
        <AppText style={styles.appName}>Split Bill</AppText>
        <AppText style={styles.tagline}>Smart bill splitter</AppText>
        <View style={styles.divider} />
        <AppText style={styles.developer}>by KepoX</AppText>
      </Animated.View>

      <View style={styles.loadingContainer}>
        <View style={styles.loadingBar}>
          <Animated.View
            style={[
              styles.loadingProgress,
              {
                transform: [{ scaleX: fadeAnim }],
              },
            ]}
          />
        </View>
        <AppText style={styles.loadingText}>Memuat...</AppText>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrapper: {
    marginBottom: 24,
  },
  logo: {
    width: 140,
    height: 140,
  },
  textContainer: {
    alignItems: 'center',
    marginBottom: 48,
  },
  appName: {
    fontSize: 34,
    fontWeight: '700',
    color: colors.text,
    letterSpacing: 0.2,
  },
  tagline: {
    fontSize: 14,
    fontWeight: '400',
    color: colors.accent,
    letterSpacing: 0.2,
    marginTop: 4,
  },
  divider: {
    width: 56,
    height: 2,
    backgroundColor: colors.accent,
    marginVertical: 16,
    borderRadius: 1,
  },
  developer: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.textDim,
    letterSpacing: 0.2,
  },
  loadingContainer: {
    width: '70%',
    alignItems: 'center',
  },
  loadingBar: {
    width: '100%',
    height: 3,
    backgroundColor: colors.surface,
    borderRadius: 2,
    overflow: 'hidden',
    marginBottom: 12,
  },
  loadingProgress: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.accent,
    borderRadius: 2,
    transformOrigin: 'left',
  },
  loadingText: {
    fontSize: 11,
    color: colors.textSubtle,
    letterSpacing: 0.2,
  },
});
