import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ExploreScreen() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <Text style={styles.title}>ပင်စင်အထောက်အကူ</Text>
        <Text style={styles.description}>
          လစာနှင့် ပင်စင်ကျန်ငွေများကို တွက်ချက်ရန် အောက်ပါ tab များကို အသုံးပြုပါ။
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F2F4F3',
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  title: {
    color: '#1565C0',
    fontSize: 22,
    fontWeight: '700',
    marginBottom: 12,
  },
  description: {
    color: '#46524A',
    fontSize: 16,
    lineHeight: 25,
    textAlign: 'center',
  },
});
