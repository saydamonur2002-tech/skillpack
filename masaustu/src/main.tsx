import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import 'flexlayout-react/style/dark.css';
import 'react-grid-layout/css/styles.css';
import './tasarim/belirtec.css';
import './tasarim/genel.css';
import { ConfigProvider } from 'antd';
import tr from 'antd/locale/tr_TR';
import dayjs from 'dayjs';
import 'dayjs/locale/tr';
import { createRoot } from 'react-dom/client';
import Masaustu from './masaustu/Masaustu';
import { antTema } from './tasarim/tema';

dayjs.locale('tr');
createRoot(document.getElementById('kok')!).render(<ConfigProvider locale={tr} theme={antTema()}><Masaustu /></ConfigProvider>);
