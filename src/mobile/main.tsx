import { startApp } from "../bootstrap";
import "./mobile.css";
import { MobileApp } from "./MobileApp";
import { shareLoginWithWidgets } from "./widgets";

shareLoginWithWidgets();
startApp(MobileApp);
