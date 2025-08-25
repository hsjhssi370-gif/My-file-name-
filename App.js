// PanchPal — आपकी 5-टुकड़ों वाली दिनचर्या सहायक ऐप (Hindi AI Routine Assistant)
// ---------------------------------------------------------------------------
// App.js में नीचे का पूरा कोड पेस्ट करें.
// ---------------------------------------------------------------------------

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, SafeAreaView, View, Text, TextInput, TouchableOpacity, FlatList, Switch, Alert, ScrollView } from 'react-native';
import * as Speech from 'expo-speech';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { format, parse, isAfter, isBefore } from 'date-fns';

// ---------------- UI helpers ----------------
const colors = {
  bg: '#0b1220',
  card: '#101a2b',
  accent: '#7c5cff',
  accent2: '#14b8a6',
  text: '#e6edf3',
  sub: '#a0aec0',
  danger: '#ef4444',
  ok: '#22c55e',
  line: '#1f2a44'
};

const Chip = ({ label, active=false, onPress }) => (
  <TouchableOpacity onPress={onPress} style={{
    backgroundColor: active ? colors.accent : colors.card,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    marginRight: 8,
    borderWidth: 1,
    borderColor: colors.line
  }}>
    <Text style={{ color: colors.text, fontWeight: '600' }}>{label}</Text>
  </TouchableOpacity>
);

function Section({ title, children, right }){
  return (
    <View style={{ marginVertical: 10 }}>
      <View style={{ flexDirection:'row', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
        <Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{title}</Text>
        {right}
      </View>
      <View style={{ backgroundColor: colors.card, borderRadius: 16, padding: 12, borderWidth:1, borderColor:colors.line }}>{children}</View>
    </View>
  );
}

// ---------------- Data Model ----------------
const DEFAULT_BLOCKS = [
  { id: 'study',    title: 'Padhai',   time: '06:00', speakText: 'Ab padhai ka time hai.', enabled: true },
  { id: 'coaching', title: 'Coaching', time: '08:30', speakText: 'Coaching ke liye tayyar ho jaiye.', enabled: true },
  { id: 'rest',     title: 'Rest',     time: '13:00', speakText: 'Thoda rest karne ka samay.', enabled: true },
  { id: 'exercise', title: 'Exercise', time: '17:30', speakText: 'Exercise ka time aa gaya.', enabled: false },
  { id: 'other',    title: 'Other',    time: '21:00', speakText: 'Din ka samapan, halka revision.', enabled: true },
];

const STORAGE_KEYS = {
  blocks: 'PP_BLOCKS',
  tasks: 'PP_TASKS',
  settings: 'PP_SETTINGS',
  notifIds: 'PP_NOTIF_IDS',
};

// ---------------- Notifications config ----------------
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function askPermissions(){
  const { status } = await Notifications.requestPermissionsAsync();
  if(status !== 'granted') Alert.alert('Permission required', 'Notifications ke bina yaad-dilana kaam nahi karega');
}

async function scheduleDailyNotification(identifier, hhmm, body){
  const idsStr = await AsyncStorage.getItem(STORAGE_KEYS.notifIds);
  const ids = idsStr ? JSON.parse(idsStr) : {};
  if(ids[identifier]){
    try { await Notifications.cancelScheduledNotificationAsync(ids[identifier]); } catch(e) {}
  }

  const [h,m] = hhmm.split(':').map(Number);
  const trigger = { hour: h, minute: m, repeats: true };
  const id = await Notifications.scheduleNotificationAsync({
    content: { title: 'PanchPal', body, sound: 'default' },
    trigger,
  });
  ids[identifier] = id;
  await AsyncStorage.setItem(STORAGE_KEYS.notifIds, JSON.stringify(ids));
}

async function cancelAllScheduled(){
  await Notifications.cancelAllScheduledNotificationsAsync();
  await AsyncStorage.removeItem(STORAGE_KEYS.notifIds);
}

// ---------------- Main App ----------------
export default function App(){
  const [blocks, setBlocks] = useState(DEFAULT_BLOCKS);
  const [tasks, setTasks] = useState([]);
  const [hindiVoice, setHindiVoice] = useState(null);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      await askPermissions();
      const [b, t, s] = await Promise.all([
        AsyncStorage.getItem(STORAGE_KEYS.blocks),
        AsyncStorage.getItem(STORAGE_KEYS.tasks),
        AsyncStorage.getItem(STORAGE_KEYS.settings),
      ]);
      if(b) setBlocks(JSON.parse(b));
      if(t) setTasks(JSON.parse(t));
      if(s){
        const js = JSON.parse(s);
        setAutoSpeak(js.autoSpeak ?? true);
      }
      const voices = await Speech.getAvailableVoicesAsync();
      const hi = voices?.find(v => (v.language?.startsWith('hi') || v.identifier?.toLowerCase().includes('hindi')));
      setHindiVoice(hi?.identifier || null);
      setLoading(false);
    })();
  }, []);

  useEffect(() => { if(!loading) AsyncStorage.setItem(STORAGE_KEYS.blocks, JSON.stringify(blocks)); }, [blocks, loading]);
  useEffect(() => { if(!loading) AsyncStorage.setItem(STORAGE_KEYS.tasks, JSON.stringify(tasks)); }, [tasks, loading]);
  useEffect(() => { if(!loading) AsyncStorage.setItem(STORAGE_KEYS.settings, JSON.stringify({ autoSpeak })); }, [autoSpeak, loading]);

  useEffect(() => {
    if(loading) return;
    (async () => {
      for(const b of blocks){
        if(b.enabled){
          await scheduleDailyNotification(`block_${b.id}`, b.time, `${b.title}: ${b.speakText}`);
        }
      }
    })();
  }, [blocks, loading]);

  const speak = (text) => {
    Speech.stop();
    Speech.speak(text, { language: 'hi-IN', voice: hindiVoice || undefined, pitch: 1.02, rate: 0.95 });
  };

  const nextBlock = useMemo(() => {
    try{
      const now = new Date();
      const todayBlocks = blocks.filter(b=>b.enabled).slice().sort((a,b)=>a.time.localeCompare(b.time));
      for(const b of todayBlocks){
        const t = parse(b.time, 'HH:mm', now);
        if(isAfter(t, now)) return b;
      }
      return todayBlocks[0] || null;
    }catch(e){ return null; }
  }, [blocks]);

  const addTask = (text, blockId=null) => {
    if(!text?.trim()) return;
    const newTask = { id: Date.now().toString(), text: text.trim(), blockId, done:false };
    setTasks(prev=>[newTask, ...prev]);
  };

  const toggleTask = (id) => setTasks(prev=>prev.map(t => t.id===id ? { ...t, done: !t.done } : t));
  const removeTask = (id) => setTasks(prev=>prev.filter(t=>t.id!==id));

  const updateBlock = (id, patch) => setBlocks(prev => prev.map(b=> b.id===id ? { ...b, ...patch } : b));
  const addCustomBlock = () => {
    const idx = blocks.length + 1;
    const nb = { id: `custom_${idx}`, title:`Custom ${idx}`, time:'15:00', speakText:'Naya block.', enabled:true };
    setBlocks(prev=>[...prev, nb]);
  };

  const speakNow = () => {
    const msg = nextBlock ? `Agla time ${nextBlock.title} ke liye ${nextBlock.time} par set hai. ${nextBlock.speakText}` : 'Aaj koi block set nahi hai.';
    speak(msg);
  };

  const resetAll = async () => {
    Alert.alert('Reset?', 'Saare schedule aur tasks reset ho jayenge', [
      { text:'Cancel', style:'cancel' },
      { text:'Reset', style:'destructive', onPress: async ()=>{
          setBlocks(DEFAULT_BLOCKS);
          setTasks([]);
          setAutoSpeak(true);
          await cancelAllScheduled();
        } }
    ]);
  };

  useEffect(() => {
    const sub = Notifications.addNotificationReceivedListener((n) => {
      if(autoSpeak){
        const body = n.request?.content?.body || 'Yad-dilawa';
        speak(body);
      }
    });
    return () => sub.remove();
  }, [autoSpeak, hindiVoice]);

  const [taskText, setTaskText] = useState('');
  const [taskBlock, setTaskBlock] = useState(null);

  return (
    <SafeAreaView style={{ flex:1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={{ color: colors.text, fontSize: 26, fontWeight: '800', marginBottom: 4 }}>PanchPal</Text>
        <Text style={{ color: colors.sub, marginBottom: 12 }}>Aapka AI routine saathi — 5 प्राथमिक blocks + aapke custom blocks. Time aane par बोलेगा और notification bhi dega.</Text>

        <Section title="Quick Announce" right={
          <TouchableOpacity onPress={speakNow} style={{ backgroundColor: colors.accent2, paddingVertical:8, paddingHorizontal:12, borderRadius:12 }}>
            <Text style={{ color:'#001410', fontWeight:'700' }}>Agla Kya Hai? 🔊</Text>
          </TouchableOpacity>
        }>
          <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between' }}>
            <Text style={{ color: colors.text }}>Auto Speak on Notifications</Text>
            <Switch value={autoSpeak} onValueChange={setAutoSpeak} trackColor={{ true: colors.accent2 }} />
          </View>
        </Section>

        <Section title="Daily Blocks (हर दिन के समय)">
          {blocks.map(b => (
            <View key={b.id} style={{ borderBottomWidth:1, borderBottomColor: colors.line, paddingVertical:10 }}>
              <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between' }}>
                <View style={{ flex: 1, paddingRight: 8 }}>
                  <Text style={{ color: colors.sub, fontSize: 12 }}>{b.id}</Text>
                  <TextInput
                    value={b.title}
                    onChangeText={(t)=>updateBlock(b.id, { title: t })}
                    placeholder="Title"
                    placeholderTextColor={colors.sub}
                    style={{ color: colors.text, fontSize: 16, fontWeight:'700' }}
                  />
                  <TextInput
                    value={b.speakText}
                    onChangeText={(t)=>updateBlock(b.id, { speakText: t })}
                    placeholder="Speech text"
                    placeholderTextColor={colors.sub}
                    style={{ color: colors.text, marginTop:4 }}
                  />
                </View>
                <View style={{ width: 90 }}>
                  <Text style={{ color: colors.sub, fontSize: 12 }}>HH:MM</Text>
                  <TextInput
                    value={b.time}
                    onChangeText={(t)=>updateBlock(b.id, { time: t })}
                    keyboardType="numeric"
                    placeholder="06:00"
                    placeholderTextColor={colors.sub}
                    style={{ color: colors.text, fontSize:18, backgroundColor:'#0e1730', padding:8, borderRadius:12, textAlign:'center', borderWidth:1, borderColor:colors.line }}
                  />
                  <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between', marginTop:6 }}>
                    <Text style={{ color: colors.sub }}>On</Text>
                    <Switch value={b.enabled} onValueChange={(v)=>updateBlock(b.id, { enabled: v })} trackColor={{ true: colors.accent }} />
                  </View>
                </View>
              </View>
            </View>
          ))}
          <TouchableOpacity onPress={addCustomBlock} style={{ backgroundColor: colors.card, borderWidth:1, borderColor: colors.accent, borderStyle:'dashed', padding:12, borderRadius:12, marginTop:10, alignItems:'center' }}>
            <Text style={{ color: colors.accent, fontWeight:'700' }}>+ Add Custom Block</Text>
          </TouchableOpacity>
        </Section>

        <Section title="Tasks / Kaam">
          <View style={{ flexDirection:'row', marginBottom:10 }}>
            <TextInput
              value={taskText}
              onChangeText={setTaskText}
              placeholder="Naya kaam..."
              placeholderTextColor={colors.sub}
              style={{ flex:1, color: colors.text, backgroundColor:'#0e1730', padding:12, borderRadius:12, borderWidth:1, borderColor:colors.line }}
            />
          </View>

          <Text style={{ color: colors.sub, marginBottom:6 }}>Is kaam ko kis block se jodna hai?</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
            <Chip label="None" active={taskBlock===null} onPress={()=>setTaskBlock(null)} />
            {blocks.map(b => (
              <Chip key={b.id} label={`${b.title} (${b.time})`} active={taskBlock===b.id} onPress={()=>setTaskBlock(b.id)} />
            ))}
          </ScrollView>

          <TouchableOpacity onPress={()=>{ addTask(taskText, taskBlock); setTaskText(''); }} style={{ backgroundColor: colors.accent, padding:12, borderRadius:12, alignItems:'center' }}>
            <Text style={{ color:'#120a3d', fontWeight:'800' }}>+ Add Task</Text>
          </TouchableOpacity>

          <View style={{ height: 10 }} />
          {tasks.length === 0 ? (
            <Text style={{ color: colors.sub }}>Abhi koi task nahi. Upar se add karein.</Text>
          ) : (
            <FlatList
              data={tasks}
              keyExtractor={t=>t.id}
              renderItem={({ item }) => (
                <View style={{ backgroundColor: colors.card, borderWidth:1, borderColor: colors.line, borderRadius:12, padding:10, marginVertical:6 }}>
                  <View style={{ flexDirection:'row', alignItems:'center', justifyContent:'space-between' }}>
                    <TouchableOpacity onPress={()=>toggleTask(item.id)} style={{ backgroundColor: item.done? colors.ok : 'transparent', borderWidth:1, borderColor: item.done? colors.ok : colors.line, width:22, height:22, borderRadius:6, marginRight:8 }} />
                    <View style={{ flex:1 }}>
                      <Text style={{ color: colors.text, fontWeight:'600', textDecorationLine: item.done? 'line-through':'none' }}>{item.text}</Text>
                      {item.blockId && (
                        <Text style={{ color: colors.sub, fontSize:12 }}>Linked: {blocks.find(b=>b.id===item.blockId)?.title} @ {blocks.find(b=>b.id===item.blockId)?.time}</Text>
                      )}
                    </View>
                    <TouchableOpacity onPress={()=>removeTask(item.id)}>
                      <Text style={{ color: colors.danger, fontWeight:'700' }}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            />
          )}
        </Section>

        <Section title="Utilities" right={
          <TouchableOpacity onPress={resetAll}>
            <Text style={{ color: colors.danger, fontWeight:'700' }}>Reset All</Text>
          </TouchableOpacity>
        }>
          <Text style={{ color: colors.sub }}>
            {`• Time फॉर्मेट HH:MM (24h) रखें — उदाहरण 06:00, 13:15
\n• Notifications रोज़ repeat होंगे; बदलाव करते ही auto-reschedule हो जाता है.
\n• Foreground में आने वाली notification पर app बोलेगा (Auto Speak on हो तो).`}
          </Text>
        </Section>

        <Text style={{ color: colors.sub, textAlign:'center', marginTop: 8 }}>Tip: 5 मुख्य blocks रखें — Focused Padhai, Coaching, Rest, Revision, Exercise. Baaki custom me dal sakte हैं.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}