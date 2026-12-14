import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ScanScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <View style={styles.content}>
        <View style={styles.iconWrap}>
          <Ionicons name="construct-outline" size={42} color="#1B5E20" />
        </View>
        <Text style={styles.title}>ပြုပြင်ဆဲ</Text>
        <Text style={styles.message}>
          အမိန့်စာ စကန်ဖတ်ခြင်းလုပ်ဆောင်ချက်ကို နောက်အဆင့်တွင် ပြင်ဆင်ပါမည်။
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingBottom: 36,
  },
  iconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: '#E1EFE3',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: {
    color: '#1B5E20',
    fontSize: 24,
    fontWeight: '700',
    marginBottom: 10,
  },
  message: {
    color: '#46524A',
    fontSize: 16,
    lineHeight: 25,
    textAlign: 'center',
  },
});
