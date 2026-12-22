import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import {
  Banner,
  Body,
  Button,
  Card,
  Divider,
  Field,
  Muted,
  Pill,
  Screen,
} from '../components/ui';
import { isFirebaseConfigured } from '../config';
import { useRouteGuard } from '../hooks/useRouteGuard';
import { createGame, joinGame } from '../lib/api';
import { errorMessage } from '../lib/format';
import { newGameCode, normalizeCode } from '../lib/ids';
import { useGame } from '../state/GameProvider';
import { useSession } from '../state/SessionProvider';
import { colors, radii, space } from '../theme';

export default function HomeScreen() {
  useRouteGuard('/');

  const { session, setProfile } = useSession();
  const { game, loading } = useGame();

  const [name, setName] = useState(session.name);
  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session.name) setName(session.name);
  }, [session.name]);

  // A game that no longer exists must not trap the player on a dead screen.
  useEffect(() => {
    if (!loading && session.gameCode && !game && !busy) {
      void setProfile({ gameCode: null });
    }
  }, [loading, session.gameCode, game, busy, setProfile]);

  const requireName = (): string | null => {
    const clean = name.trim();
    if (clean.length < 2) {
      setError('Pick a name first (2+ characters).');
      return null;
    }
    return clean;
  };

  const handleCreate = async () => {
    const clean = requireName();
    if (!clean) return;
    setBusy('create');
    setError(null);
    try {
      const code = newGameCode();
      await createGame({ code, hostId: session.playerId, hostName: clean });
      await setProfile({ name: clean, gameCode: code });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  const handleJoin = async () => {
    const clean = requireName();
    if (!clean) return;
    const code = normalizeCode(joinCode);
    if (code.length !== 5) {
      setError('Game codes are five characters.');
      return;
    }
    setBusy('join');
    setError(null);
    try {
      await joinGame(code, session.playerId, clean);
      await setProfile({ name: clean, gameCode: code });
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen scroll>
      <View style={styles.hero}>
        <Pill label="Live manhunt" tone="hunter" />
        <Image
          source={require('../../assets/logo-light.png')}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Runoff"
        />
        <Body style={styles.tagline}>
          One Hunter. Up to nine Runners. One zone you cannot leave.
        </Body>
      </View>

      {!isFirebaseConfigured ? <SetupCard /> : null}

      <Card title="Your name">
        <Field
          value={name}
          onChangeText={(value) => {
            setName(value);
            if (error) setError(null);
          }}
          placeholder="What should we call you?"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={18}
          returnKeyType="done"
        />
      </Card>

      <Button
        label="Host a hunt"
        onPress={() => void handleCreate()}
        loading={busy === 'create'}
        disabled={!isFirebaseConfigured}
      />

      <Divider label="or join one" />

      <Card title="Game code">
        <Field
          value={joinCode}
          onChangeText={(value) => {
            setJoinCode(normalizeCode(value));
            if (error) setError(null);
          }}
          placeholder="ABC12"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={5}
          returnKeyType="go"
          onSubmitEditing={() => void handleJoin()}
          style={styles.codeField}
        />
        <Button
          label="Join hunt"
          variant="secondary"
          onPress={() => void handleJoin()}
          loading={busy === 'join'}
          disabled={!isFirebaseConfigured || joinCode.length < 5}
        />
      </Card>

      {error ? <Banner tone="danger" title="Not so fast" body={error} /> : null}

      <Muted style={styles.footnote}>
        Location is shared only while a hunt runs. Keep the app open and allow
        background location, or you drop out of the game.
      </Muted>
    </Screen>
  );
}

function SetupCard() {
  return (
    <Card title="Connect Firebase" style={styles.setup}>
      <Body>
        Runoff syncs positions through Firebase Realtime Database. Add these to
        <Body style={styles.inlineCode}> .env</Body> and restart the dev server:
      </Body>
      <Muted>
        {'EXPO_PUBLIC_FIREBASE_API_KEY\n' +
          'EXPO_PUBLIC_FIREBASE_DATABASE_URL\n' +
          'EXPO_PUBLIC_FIREBASE_PROJECT_ID\n' +
          'EXPO_PUBLIC_FIREBASE_APP_ID\n' +
          'EXPO_PUBLIC_GOOGLE_MAPS_API_KEY'}
      </Muted>
      <Muted>See README.md for the full walkthrough.</Muted>
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: {
    gap: space(2),
    paddingTop: space(6),
    paddingBottom: space(6),
  },
  logo: {
    width: 290,
    height: 39,
  },
  tagline: {
    color: colors.muted,
    maxWidth: 320,
  },
  footnote: {
    marginTop: 'auto',
    paddingTop: space(6),
    fontSize: 12,
    color: colors.faint,
  },
  setup: {
    borderColor: colors.amber,
    backgroundColor: colors.amberDim,
  },
  inlineCode: {
    fontSize: 15,
    color: colors.amber,
    fontWeight: '700',
  },
  codeField: {
    // Keep the code wide and legible.
    borderRadius: radii.md,
  },
});
